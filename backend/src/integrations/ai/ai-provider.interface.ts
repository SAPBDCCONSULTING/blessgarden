import { z, ZodType } from 'zod';

/**
 * AI provider abstraction (BRD 14.9): one interface covering text
 * generation, image understanding and embeddings. The provider and models
 * are configured with environment variables, so the provider can change
 * without touching feature modules.
 */

export interface AiImage {
  /** base64 data URL of an image the model should look at */
  dataUrl: string;
}

export interface AiRequest<T = unknown> {
  /** System prompt (already redacted of personal data by the caller). */
  system?: string;
  /** User prompt/content. */
  prompt?: string;
  /** Images for vision features (photo description). */
  images?: AiImage[];
  /** When provided the answer must parse as this schema. */
  schema?: z.ZodTypeAny;
  /**
   * Deterministic result used by the development mock provider so the demo
   * works without any external API key. The real provider ignores this.
   */
  mock?: { text: string; value?: T };
  maxTokens?: number;
  temperature?: number;
  model?: string;
}

export interface AiTextResult<T = unknown> {
  text: string;
  value?: T;
  tokensIn: number;
  tokensOut: number;
  model: string;
}

export interface AiProvider {
  readonly name: string;
  readonly supportsVision: boolean;
  readonly supportsEmbeddings: boolean;
  generate<T>(req: AiRequest<T>): Promise<AiTextResult<T>>;
  embed(texts: string[]): Promise<number[][]>;
}

export class AiProviderError extends Error {}

/** Graceful-failure timeouts (BRD 14.9). */
export const AI_TIMEOUT_MS = 30_000;

export { z };
