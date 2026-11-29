import { Module } from '@nestjs/common';
import { env } from '../../config/env';
import { AiProvider } from './ai-provider.interface';
import { OpenAiProvider } from './openai.provider';
import { MockAiProvider } from './mock.provider';

export const AI_PROVIDER = 'AI_PROVIDER';

export function makeAiProvider(): AiProvider {
  return env().AI_PROVIDER === 'openai' ? new OpenAiProvider() : new MockAiProvider();
}

/**
 * GLOBAL-safe: modules must import AiProviderModule (or rely on DI tokens)
 * before using the AI_PROVIDER — it is exported globally.
 */
@Module({
  providers: [{ provide: AI_PROVIDER, useFactory: makeAiProvider }],
  exports: [AI_PROVIDER],
})
export class AiProviderModule {}
