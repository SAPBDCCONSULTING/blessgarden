import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.module';
import { UserContext, isAdminLike } from '../../common/user-context';
import { truncate } from '../../common/utils/text';
import { AiManager } from './ai.manager';
import { EmbeddingsService } from './embeddings.service';
import { loadPrompt } from './prompts';
import { z } from 'zod';

const AnswerSchema = z.object({
  answer: z.string().min(1),
  citations: z.array(z.object({ type: z.string(), id: z.string().optional(), title: z.string().optional() })).default([]),
  noAnswer: z.boolean().optional(),
  maybeOutdated: z.boolean().optional(),
});
export type AssistantAnswer = z.infer<typeof AnswerSchema>;

interface Source {
  type: string;
  id: string;
  title: string;
  text: string;
  url: string;
  date?: Date;
  boost?: number;
}

/**
 * Community AI Assistant (BRD 14.2): answers ONLY from approved community
 * information the asking user is allowed to see. Permission filtering
 * happens BEFORE the prompt is built (BRD 14.9). Private complaints,
 * private profiles, internal notes, restricted documents and the
 * "involves another household" field are never retrievable.
 */
@Injectable()
export class AssistantService {
  constructor(
    private prisma: PrismaService,
    private ai: AiManager,
    private embeddings: EmbeddingsService,
  ) {}

  async ask(user: UserContext, question: string): Promise<AssistantAnswer | null> {
    if (!(await this.ai.isEnabled('assistant_qa'))) return null;

    const sources = await this.gatherSources(user, question);
    if (sources.length === 0) {
      return {
        answer:
          "I could not find anything in the community's approved information about that. Please check with the committee.",
        citations: [],
        noAnswer: true,
      };
    }

    const context = sources
      .map((s, i) => `[${i + 1}] (${s.type}) ${s.title}${s.date ? ' — ' + s.date.toISOString().slice(0, 10) : ''}\n${s.text}`)
      .join('\n\n');

    const fallback = this.buildFallbackAnswer(sources);
    const result = await this.ai.run<AssistantAnswer>('assistant_qa', user.id, {
      system: loadPrompt('assistant-system.v1'),
      prompt: loadPrompt('assistant-answer.v1', { question, context }),
      schema: AnswerSchema,
      mock: { text: JSON.stringify(fallback), value: fallback },
      maxTokens: 700,
    });
    return result?.value ?? fallback;
  }

  private buildFallbackAnswer(sources: Source[]): AssistantAnswer {
    const top = sources.slice(0, 3);
    if (top.length === 0) {
      return {
        answer: 'I could not find community information for that. Please check with the committee.',
        citations: [],
        noAnswer: true,
      };
    }
    return {
      answer:
        'Here is what the community information says:\n\n' +
        top.map((s) => `• ${s.title} (${s.type}) — ${truncate(s.text, 180)}`).join('\n') +
        '\n\nOpen the cited items for the full details.',
      citations: top.map((s) => ({ type: s.type, id: s.id, title: s.title })),
    };
  }

  /** Permission-first retrieval: every candidate is allowed for this user. */
  private async gatherSources(user: UserContext, question: string): Promise<Source[]> {
    const keywords = question
      .toLowerCase()
      .split(/\s+|[।?.,!]+/)
      .filter((w) => w.length >= 3)
      .slice(0, 8);
    const matches = (text: string) => {
      const low = text.toLowerCase();
      return keywords.length === 0 || keywords.some((k) => low.includes(k));
    };

    const out: Source[] = [];
    const committee = isAdminLike(user);

    // 1) Announcements targeted to this user, not expired.
    const announcements = await this.prisma.announcement.findMany({
      where: { status: 'PUBLISHED', OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
      orderBy: [{ isCritical: 'desc' }, { publishedAt: 'desc' }],
      take: 80,
      include: { audiences: true },
    });
    for (const a of announcements) {
      if (!audienceMatches(user, a.audiences)) continue;
      if (!matches(`${a.title} ${a.body}`)) continue;
      out.push({
        type: 'announcement', id: a.id, title: a.title,
        text: truncate(a.body, 700), url: `/announcements/${a.id}`, date: a.publishedAt ?? undefined,
      });
    }

    // 2) Documents this user can read with extracted text.
    const docs = await this.prisma.document.findMany({
      where: {
        status: 'PUBLISHED',
        visibility: committee ? undefined : 'EVERYONE',
        isSearchable: true,
      },
      take: 150,
    });
    for (const doc of docs) {
      const chunks = await this.prisma.documentChunk.findMany({
        where: { documentId: doc.id },
        orderBy: { chunkIndex: 'asc' },
        take: 3,
      });
      const combined = chunks.map((c) => c.content).join('\n');
      if (!matches(`${doc.title} ${combined}`)) continue;
      out.push({
        type: 'document', id: doc.id, title: doc.title,
        text: truncate(combined || doc.description || '', 700), url: `/documents/${doc.id}`,
      });
    }

    // 3) Shared community issues only — private complaints never retrieved.
    const issues = await this.prisma.complaint.findMany({
      where: {
        visibility: 'COMMUNITY',
        status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED'] },
      },
      orderBy: { updatedAt: 'desc' },
      take: 60,
    });
    for (const i of issues) {
      if (!matches(`${i.title} ${i.description}`)) continue;
      out.push({
        type: 'issue', id: i.id, title: i.title,
        text: truncate(i.description, 400) + `\nStatus: ${i.status.replace(/_/g, ' ').toLowerCase()}.`,
        url: `/issues/${i.id}`,
      });
    }

    await this.gatherMore(user, matches, out);
    return this.finishSources(question, out);
  }

  private async gatherMore(user: UserContext, matches: (t: string) => boolean, out: Source[]) {
    // 4) Published posts.
    const posts = await this.prisma.communityPost.findMany({
      where: { status: 'PUBLISHED' },
      orderBy: { createdAt: 'desc' },
      take: 80,
    });
    for (const p of posts) {
      if (!matches(`${p.title} ${p.body}`)) continue;
      out.push({
        type: 'post', id: p.id, title: p.title,
        text: truncate(p.body, 500), url: `/community/${p.id}`, date: p.createdAt,
      });
    }

    const [activities, contacts, listings] = await Promise.all([
      this.prisma.activity.findMany({
        where: { status: 'SCHEDULED', startsAt: { gte: new Date() } },
        orderBy: { startsAt: 'asc' },
        take: 30,
      }),
      this.prisma.usefulContact.findMany({ where: { status: 'PUBLISHED' }, take: 80 }),
      this.prisma.marketplaceListing.findMany({
        where: { status: 'ACTIVE' },
        orderBy: { createdAt: 'desc' },
        take: 60,
      }),
    ]);
    for (const a of activities) {
      if (!matches(`${a.title} ${a.description}`)) continue;
      out.push({ type: 'activity', id: a.id, title: a.title, text: truncate(a.description, 400), url: `/activities/${a.id}` });
    }
    for (const c of contacts) {
      if (!matches(`${c.name} ${c.category} ${c.notes ?? ''}`)) continue;
      out.push({
        type: 'contact', id: c.id, title: `${c.name} (${c.category})`,
        text: `${c.name}, phone ${c.phone}, trust label: ${c.trustLabel.replace(/_/g, ' ').toLowerCase()}. ${c.notes ?? ''}`,
        url: '/directory/contacts',
      });
    }
    for (const l of listings) {
      if (!matches(`${l.title} ${l.description}`)) continue;
      out.push({ type: 'listing', id: l.id, title: l.title, text: truncate(l.description, 300), url: `/board/${l.id}` });
    }
  }

  /** Semantic re-rank with pgvector when available (semantic_search feature). */
  private async finishSources(question: string, out: Source[]): Promise<Source[]> {
    if (await this.embeddings.isVectorAvailable()) {
      const [vector] = (await this.ai.embed([question])) ?? [];
      if (vector) {
        const lit = `[${vector.join(',')}]`;
        const docRank = await this.prisma.$queryRaw<{ documentId: string; score: number }[]>`
          SELECT "documentId", 1 - ("embedding" <=> ${lit}::vector) AS score
          FROM "DocumentChunk" WHERE "embedding" IS NOT NULL
          ORDER BY score DESC LIMIT 10`;
        const postRank = await this.prisma.$queryRaw<{ postId: string; score: number }[]>`
          SELECT "postId", 1 - ("embedding" <=> ${lit}::vector) AS score
          FROM "PostChunk" WHERE "embedding" IS NOT NULL
          ORDER BY score DESC LIMIT 10`;
        const map = new Map<string, number>();
        for (const r of docRank) map.set(`document:${r.documentId}`, r.score);
        for (const r of postRank) map.set(`post:${r.postId}`, r.score);
        for (const s of out) s.boost = map.get(`${s.type}:${s.id}`) ?? 0;
        out.sort((a, b) => (b.boost ?? 0) - (a.boost ?? 0));
      }
    }
    return out.slice(0, 10);
  }
}

export function audienceMatches(
  user: UserContext,
  audiences: { audienceType: string; householdId: string | null; roleKey: string | null }[],
): boolean {
  if (audiences.length === 0) return true;
  for (const a of audiences) {
    if (a.audienceType === 'ALL') return true;
    if (a.audienceType === 'HOUSEHOLDS' && a.householdId && a.householdId === user.householdId) return true;
    if (a.audienceType === 'ROLES' && a.roleKey && user.roles.includes(a.roleKey)) return true;
  }
  return false;
}
