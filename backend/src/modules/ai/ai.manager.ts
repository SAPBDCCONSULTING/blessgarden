import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.module';
import { RateLimitService } from '../../common/security/rate-limit.service';
import { logger } from '../../common/logger';
import { redactPII } from '../../common/utils/text';
import { env } from '../../config/env';
import {
  AI_PROVIDER,
} from '../../integrations/ai/ai-provider.module';
import { AiProvider } from '../../integrations/ai/ai-provider.interface';
import { AiRequest } from '../../integrations/ai/ai-provider.interface';
import { loadPrompt } from './prompts';

export interface RunResult<T> {
  value?: T;
  text: string;
}

/**
 * Central AI manager (BRD 14.9): per-capability switches, per-user daily
 * limits, monthly cost cap with Super Admin alert, PII-redacted prompts,
 * metadata-only interaction logs (debug content behind a Super Admin switch
 * with short retention) and graceful failure — run() returns null so
 * callers use their non-AI fallback.
 */
@Injectable()
export class AiManager {
  constructor(
    private prisma: PrismaService,
    private limiter: RateLimitService,
    @Inject(AI_PROVIDER) private provider: AiProvider,
  ) {}

  async isEnabled(featureKey: string): Promise<boolean> {
    const row = await this.prisma.aIFeatureSetting.findUnique({ where: { featureKey } });
    if (row && !row.enabled) return false;
    return true; // default on until switched off
  }

  async monthlySpendUsd(): Promise<number> {
    const rows = await this.prisma.aIUsage.aggregate({
      _sum: { costUsd: true },
      where: { day: { gte: startOfMonth() } },
    });
    return rows._sum.costUsd ?? 0;
  }

  async run<T>(
    featureKey: string,
    userId: string | null,
    req: AiRequest<T>,
  ): Promise<RunResult<T> | null> {
    if (!(await this.isEnabled(featureKey))) return null;

    const spend = await this.monthlySpendUsd();
    if (spend >= env().AI_MONTHLY_BUDGET) {
      logger.warn('ai.budget', { featureKey, spend });
      return null;
    }

    if (userId) {
      const limit = this.limiter.check(`ai:user:${userId}`, env().AI_DAILY_USER_LIMIT, 86_400_000);
      if (!limit.allowed) return null;
    }

    const started = Date.now();
    const prompt = req.prompt ? redactPII(req.prompt) : undefined;
    const system = req.system ? redactPII(req.system) : undefined;

    try {
      const result = await this.provider.generate<T>({
        ...req,
        prompt,
        system,
      });
      const latencyMs = Date.now() - started;
      const cost = estimateCost(result.tokensIn, result.tokensOut);
      await Promise.all([
        this.prisma.aIInteraction.create({
          data: {
            featureKey,
            userId: userId ?? undefined,
            ok: true,
            latencyMs,
            tokensIn: result.tokensIn,
            tokensOut: result.tokensOut,
            model: result.model,
            ...(env().AI_DEBUG_LOGGING
              ? { debugPrompt: (prompt ?? '').slice(0, 4000), debugResponse: result.text.slice(0, 4000) }
              : {}),
          },
        }),
        this.prisma.aIUsage.upsert({
          where: { day_featureKey: { day: utcDay(), featureKey } },
          create: {
            day: utcDay(),
            featureKey,
            requests: 1,
            tokensIn: result.tokensIn,
            tokensOut: result.tokensOut,
            costUsd: cost,
          },
          update: {
            requests: { increment: 1 },
            tokensIn: { increment: result.tokensIn },
            tokensOut: { increment: result.tokensOut },
            costUsd: { increment: cost },
          },
        }),
      ]);
      if (result.value === undefined && !result.text) return null;
      await this.maybeAlertBudget(spend + cost);
      return { value: result.value, text: result.text };
    } catch (err) {
      await this.prisma.aIInteraction
        .create({
          data: {
            featureKey,
            userId: userId ?? undefined,
            ok: false,
            latencyMs: Date.now() - started,
            model: this.provider.name,
            error: String((err as Error)?.message ?? err).slice(0, 400),
          },
        })
        .catch(() => undefined);
      logger.warn('ai.run', { featureKey, err: String((err as Error)?.message ?? err).slice(0, 300) });
      return null;
    }
  }

  /** Embeddings for semantic search / assistant retrieval. */
  async embed(texts: string[]): Promise<number[][] | null> {
    try {
      const spend = await this.monthlySpendUsd();
      if (spend >= env().AI_MONTHLY_BUDGET) return null;
      const vectors = await this.provider.embed(texts);
      await this.prisma.aIUsage
        .upsert({
          where: { day_featureKey: { day: utcDay(), featureKey: 'semantic_search' } },
          create: {
            day: utcDay(),
            featureKey: 'semantic_search',
            requests: 1,
            costUsd: estimateCost(texts.join(' ').length / 4, 0),
          },
          update: { requests: { increment: 1 } },
        })
        .catch(() => undefined);
      return vectors;
    } catch (err) {
      logger.warn('ai.embed', { err: String((err as Error)?.message ?? err).slice(0, 200) });
      return null;
    }
  }

  /** Alert Super Admins when the cap is near (BRD 14.9). */
  private async maybeAlertBudget(currentSpend: number) {
    const budget = env().AI_MONTHLY_BUDGET;
    if (currentSpend < budget * 0.8) return;
    const dedupeKey = `ai-budget:${utcDay().toISOString().slice(0, 10)}`;
    const fired = this.limiter.check(`alert:${dedupeKey}`, 1, 86_400_000);
    if (!fired.allowed) return;
    const supers = await this.prisma.user.findMany({
      where: { status: 'ACTIVE', roles: { some: { key: 'super_admin' } } },
      select: { id: true },
    });
    for (const s of supers) {
      await this.prisma.notification
        .create({
          data: {
            userId: s.id,
            typeKey: 'admin.communication',
            title: 'AI budget alert',
            body: `The AI monthly spend is near the configured cap (about ${Math.round((currentSpend / budget) * 100)}% of $${budget}). Review usage in the AI management panel.`,
            link: '/admin/ai',
            dedupeKey,
          },
        })
        .catch(() => undefined);
    }
  }

  get providerName() {
    return this.provider.name;
  }

  /**
   * Digest summary paragraph (BRD 14.5) — one assisted short text that a
   * reviewing admin can edit. Deterministic fallback when AI is off.
   */
  async summarizeDigest(content: Record<string, unknown>): Promise<string | null> {
    const text = await this.run<string | null>(
      'digest',
      null,
      {
        system: loadPrompt('digest.v1'),
        prompt: JSON.stringify(content, null, 2),
        mock: {
          text: digestFallback(content),
          value: digestFallback(content),
        },
        maxTokens: 300,
      },
    );
    return text?.text ?? null;
  }
}

function digestFallback(content: Record<string, unknown>): string {
  const items = content.announcements as { title: string; isCritical: boolean }[] | undefined;
  const acts = content.activities as { title: string }[] | undefined;
  const parts: string[] = [];
  if (items && items.length > 0) {
    const critical = items.filter((a) => a.isCritical);
    parts.push(
      critical.length > 0
        ? `A critical notice is active: ${critical[0].title}.`
        : `Important notices this week: ${items.slice(0, 3).map((a) => a.title).join('; ')}.`,
    );
  }
  if (acts && acts.length > 0) {
    parts.push(`Coming up: ${acts.slice(0, 3).map((a) => a.title).join(', ')}.`);
  }
  if (parts.length === 0) return 'A quiet week in the community — no new notices or activities.';
  return parts.join(' ');
}

function estimateCost(tokensIn: number, tokensOut: number): number {
  // blended estimate across common providers; usage panels refine later
  return (tokensIn * 0.15 + tokensOut * 0.6) / 1_000_000;
}

function startOfMonth(): Date {
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

function utcDay(): Date {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

