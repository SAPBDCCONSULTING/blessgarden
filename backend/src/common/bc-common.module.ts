import { Global, Module } from '@nestjs/common';
import { RateLimitService } from './security/rate-limit.service';
import { SessionLoader } from './security/session-loader';

/** Cross-cutting providers available to every module. */
@Global()
@Module({
  providers: [RateLimitService, SessionLoader],
  exports: [RateLimitService, SessionLoader],
})
export class BcCommonModule {}
