import { Injectable } from '@nestjs/common';
import { logger } from '../../common/logger';
import { env } from '../../config/env';

/**
 * OTP delivery sits behind an OtpProvider interface (BRD 4.1):
 *   - sms      : production (TRAI DLT registered sender/template). The HTTP
 *                sender implemented here is MSG91-compatible; a WhatsApp
 *                authentication template could be added as another provider.
 *   - console  : development — the OTP is written to the backend log.
 *   - fixed    : development/demo — accepts DEV_FIXED_OTP, only for accounts
 *                flagged as seed accounts.
 * console and fixed are refused at startup in production (env validation),
 * and the sms provider refuses seed accounts (AuthService enforces this).
 */
export interface OtpProvider {
  readonly name: string;
  sendOtp(phone: string, code: string): Promise<void>;
}

@Injectable()
export class ConsoleOtpProvider implements OtpProvider {
  readonly name = 'console';
  async sendOtp(phone: string, code: string): Promise<void> {
    logger.info('otp.console', { note: 'development OTP', to: phone, code });
  }
}

@Injectable()
export class FixedOtpProvider implements OtpProvider {
  readonly name = 'fixed';
  async sendOtp(): Promise<void> {
    /* nothing to send — codes are verified against DEV_FIXED_OTP */
  }
}

@Injectable()
export class SmsOtpProvider implements OtpProvider {
  readonly name = 'sms';

  async sendOtp(phone: string, code: string): Promise<void> {
    const cfg = env();
    if (!cfg.SMS_API_KEY || !cfg.SMS_SENDER_ID) {
      logger.error('otp.sms', { note: 'SMS provider not configured (missing API key / sender)' });
      throw new Error('SMS provider is not configured.');
    }
    // India requires TRAI DLT registration; the endpoint and template are
    // configured per provider account.
    const endpoint = cfg.SMS_ENDPOINT || 'https://api.msg91.com/api/v5/otp';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authkey: cfg.SMS_API_KEY,
      },
      body: JSON.stringify({
        mobile: phone,
        otp: code,
        sender: cfg.SMS_SENDER_ID,
        template_id: cfg.SMS_TEMPLATE_ID || undefined,
        otp_length: 6,
      }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      logger.error('otp.sms', { status: res.status, note: String(text).slice(0, 200) });
      throw new Error('The SMS provider rejected the request.');
    }
    logger.info('otp.sms', { note: 'OTP sent', to: phone });
  }
}

/** Returns the OTP provider selected by OTP_PROVIDER (guards in env validation). */
export function makeOtpProvider(): OtpProvider {
  switch (env().OTP_PROVIDER) {
    case 'sms':
      return new SmsOtpProvider();
    case 'fixed':
      return new FixedOtpProvider();
    case 'console':
    default:
      return new ConsoleOtpProvider();
  }
}

export const OTP_PROVIDER = 'OTP_PROVIDER';

/** SMS channel for critical alerts / decisions (BRD 13.3). Same DLT rules. */
@Injectable()
export class SmsSender {
  async send(phone: string, message: string): Promise<void> {
    const cfg = env();
    if (cfg.NODE_ENV === 'production') {
      if (!cfg.SMS_API_KEY) throw new Error('SMS provider is not configured.');
      const endpoint = cfg.SMS_ENDPOINT || 'https://api.msg91.com/api/v5/flow/';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authkey: cfg.SMS_API_KEY },
        body: JSON.stringify({ mobiles: phone, message, sender: cfg.SMS_SENDER_ID }),
      });
      if (!res.ok) throw new Error('The SMS provider rejected the request.');
    } else {
      logger.info('sms.console', { note: 'development SMS', to: phone, message });
    }
  }
}

