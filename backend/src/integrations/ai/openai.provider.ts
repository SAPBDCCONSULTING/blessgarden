import { logger } from '../../common/logger';
import { env } from '../../config/env';
import {
  AiProvider,
  AiProviderError,
  AiRequest,
  AiTextResult,
  AI_TIMEOUT_MS,
} from './ai-provider.interface';

/**
 * Works with any OpenAI-compatible API (OpenAI, Groq, Together, OpenRouter,
 * local gateways) via AI_BASE_URL + AI_API_KEY.
 */
export class OpenAiProvider implements AiProvider {
  readonly name = 'openai';
  readonly supportsVision = true;
  readonly supportsEmbeddings = true;

  private base(): string {
    return (env().AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  }

  private async chat(req: AiRequest<unknown>): Promise<AiTextResult<unknown>> {
    const cfg = env();
    const model = req.model || cfg.AI_MODEL;
    const wantsJson = !!req.schema;

    const messages: Record<string, unknown>[] = [];
    if (req.system) messages.push({ role: 'system', content: req.system });
    const userContent: { type: 'text' | 'image_url'; text?: string; image_url?: { url: string } }[] = [];
    if (req.prompt) userContent.push({ type: 'text', text: req.prompt });
    for (const img of req.images ?? []) {
      userContent.push({ type: 'image_url', image_url: { url: img.dataUrl } });
    }
    messages.push({
      role: 'user',
      content: userContent.length === 1 && userContent[0].type === 'text'
        ? userContent[0].text
        : userContent,
    });

    const attempt = async (extraInstruction?: string) => {
      const payload: Record<string, unknown> = {
        model: req.images?.length && !req.model ? cfg.AI_VISION_MODEL : model,
        messages: extraInstruction ? [...messages, { role: 'user', content: extraInstruction }] : messages,
        max_tokens: req.maxTokens ?? 900,
        temperature: req.temperature ?? 0.4,
      };
      if (wantsJson) payload.response_format = { type: 'json_object' };
      return (await this.fetchJson('/chat/completions', payload)) as {
        choices: { message: { content: string | null } }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number };
        model?: string;
      };
    };

    let response = await attempt();
    if (!response.choices?.[0]?.message?.content) {
      throw new AiProviderError('The AI provider returned an empty response.');
    }
    let text = response.choices[0].message.content as string;

    if (wantsJson) {
      const parsed = safeParseJson(text);
      if (!parsed) {
        // One retry with a corrective instruction (graceful, bounded).
        response = await attempt('Return ONLY valid JSON with no commentary, matching the requested schema.');
        text = response.choices?.[0]?.message?.content ?? text;
      }
    }

    let value: unknown;
    if (req.schema) {
      const parsed = safeParseJson(text);
      try {
        value = req.schema.parse(parsed);
      } catch (err) {
        throw new AiProviderError(`The AI response did not match the expected structure (${(err as Error).message.slice(0, 120)}).`);
      }
    }

    return {
      text,
      value,
      tokensIn: response.usage?.prompt_tokens ?? 0,
      tokensOut: response.usage?.completion_tokens ?? 0,
      model: response.model ?? model,
    };
  }

  async generate<T>(req: AiRequest<T>): Promise<AiTextResult<T>> {
    return (await this.chat(req)) as AiTextResult<T>;
  }

  async embed(texts: string[]): Promise<number[][]> {
    const cfg = env();
    const response = (await this.fetchJson('/embeddings', {
      model: cfg.AI_EMBEDDING_MODEL,
      input: texts,
      dimensions: cfg.AI_EMBEDDING_DIMENSIONS || undefined,
    })) as { data: { embedding: number[]; index: number }[] };

    const sorted = [...(response.data ?? [])].sort((a, b) => a.index - b.index);
    const vectors = sorted.map((d) => d.embedding);
    if (vectors.length !== texts.length) {
      throw new AiProviderError('The AI provider returned the wrong number of embeddings.');
    }
    return vectors.map((v) => {
      const dim = cfg.AI_EMBEDDING_DIMENSIONS;
      return v.slice(0, dim);
    });
  }

  private async fetchJson(path: string, payload: unknown): Promise<unknown> {
    const cfg = env();
    if (!cfg.AI_API_KEY) throw new AiProviderError('AI_API_KEY is not configured.');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
    try {
      const res = await fetch(this.base() + path, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${cfg.AI_API_KEY}`,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        logger.warn('ai.http', { status: res.status, note: String(body).slice(0, 300) });
        throw new AiProviderError(`The AI provider responded with status ${res.status}.`);
      }
      return await res.json();
    } catch (err) {
      if (err instanceof AiProviderError) throw err;
      if ((err as Error)?.name === 'AbortError') {
        throw new AiProviderError('The AI provider timed out.');
      }
      throw new AiProviderError('Could not reach the AI provider.');
    } finally {
      clearTimeout(timer);
    }
  }
}

function safeParseJson(text: string): unknown | null {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    // tolerate fenced JSON responses
    const match = /```(?:json)?\s*([\s\S]*?)```/.exec(trimmed);
    if (match) {
      try {
        return JSON.parse(match[1].trim());
      } catch {
        /* fall through */
      }
    }
    return null;
  }
}
