import { Global, Module, Provider } from '@nestjs/common';
import { EMAIL_PROVIDER, makeEmailProvider } from './email-providers';

const emailProvider: Provider = {
  provide: EMAIL_PROVIDER,
  useFactory: makeEmailProvider,
};

@Global()
@Module({
  providers: [emailProvider],
  exports: [EMAIL_PROVIDER],
})
export class EmailModule {}
