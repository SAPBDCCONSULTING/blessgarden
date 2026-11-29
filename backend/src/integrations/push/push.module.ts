import { Global, Module } from '@nestjs/common';
import { PushService } from './push.service';

/** Web Push integration — global so notification paths can use it directly. */
@Global()
@Module({
  providers: [PushService],
  exports: [PushService],
})
export class PushModule {}
