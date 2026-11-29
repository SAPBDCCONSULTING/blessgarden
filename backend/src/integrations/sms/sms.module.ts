import { Global, Module, Provider } from '@nestjs/common';
import { OTP_PROVIDER, SmsSender, makeOtpProvider } from './otp-providers';

/**
 * SMS integration: OTP delivery provider (chosen by OTP_PROVIDER) and a
 * generic SMS sender for critical alerts. WhatsApp can be added later behind
 * the same interface (BRD 13.3).
 */
const otpProvider: Provider = {
  provide: OTP_PROVIDER,
  useFactory: makeOtpProvider,
};

@Global()
@Module({
  providers: [otpProvider, SmsSender],
  exports: [OTP_PROVIDER, SmsSender],
})
export class SmsModule {}
