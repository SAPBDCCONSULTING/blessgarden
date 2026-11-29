import { env } from '../../config/env';
import {
  AiProvider,
  AiProviderError,
  AiRequest,
  AiTextResult,
} from './ai-provider.interface';

/**
 * Deterministic development/demo provider. It needs no external API and no
 * network access: structured requests return the caller-provided mock
 * result (real domain heuristics supplied by feature services), embeddings
 * are stable hash-based vectors, and unplanned calls fail softly so the
 * feature falls back to its non-AI path (BRD 14.1: every AI feature has a
 * working fallback).
 */
export class MockAiProvider implements AiProvider {
  readonly name = 'mock';
  readonly supportsVision = true;
  readonly supportsEmbeddings = true;

  async generate<T>(req: AiRequest<T>): Promise<AiTextResult<T>> {
    if (req.schema) {
      if (!req.mock || !('value' in req.mock) ) {
        throw new AiProviderError('Mock provider: no deterministic result configured for this request.');
      }
      const value = req.schema.parse(req.mock.value);
      return {
        text: req.mock.text,
        value,
        tokensIn: 0,
        tokensOut: 0,
        model: 'mock',
      };
    }
    if (!req.mock?.text) {
      throw new AiProviderError('Mock provider: no deterministic result configured for this request.');
    }
    return { text: req.mock.text, tokensIn: 0, tokensOut: 0, model: 'mock' };
  }

  async embed(texts: string[]): Promise<number[][]> {
    const dim = Math.min(env().AI_EMBEDDING_DIMENSIONS || 1536, 1536);
    return texts.map((t) => pseudoVector(t, dim));
  }
}

/** Stable pseudo-random embedding derived from text content (unit norm). */
function pseudoVector(text: string, dim: number): number[] {
  const vec = new Array<number>(dim);
  let h1 = 0x9e3779b9 ^ text.length;
  let h2 = 0x85ebca6b;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  let s = (h1 ^ h2) >>> 0;
  let sum = 0;
  for (let i = 0; i < dim; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    vec[i] = ((s % 20000) - 10000) / 10000;
    sum += vec[i] * vec[i];
  }
  const norm = Math.sqrt(sum) || 1;
  return vec.map((v) => v / norm);
}
