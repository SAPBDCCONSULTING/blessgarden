import { Injectable } from '@nestjs/common';
import nodemailer from 'nodemailer';
import { logger } from '../../common/logger';
import { env } from '../../config/env';

/**
 * Email integration (BRD 13.3): optional channel — weekly digests and
 * messages to residents who provided an address. console provider logs in
 * development; smtp sends via nodemailer.
 */
export interface EmailProvider {
  readonly name: string;
  send(to: string, subject: string, textBody: string, htmlBody?: string): Promise<void>;
}

@Injectable()
export class ConsoleEmailProvider implements EmailProvider {
  readonly name = 'console';
  async send(to: string, subject: string, textBody: string): Promise<void> {
    logger.info('email.console', { to, subject, note: textBody.slice(0, 300) });
  }
}

@Injectable()
export class SmtpEmailProvider implements EmailProvider {
  readonly name = 'smtp';
  private transporter?: ReturnType<typeof nodemailer.createTransport>;

  private get transport() {
    if (!this.transporter) {
      const cfg = env();
      this.transporter = nodemailer.createTransport({
        host: cfg.SMTP_HOST,
        port: cfg.SMTP_PORT,
        secure: cfg.SMTP_PORT === 465,
        auth: cfg.SMTP_USER ? { user: cfg.SMTP_USER, pass: cfg.SMTP_PASSWORD } : undefined,
      });
    }
    return this.transporter;
  }

  async send(to: string, subject: string, textBody: string, htmlBody?: string): Promise<void> {
    const cfg = env();
    await this.transport.sendMail({
      from: cfg.EMAIL_FROM,
      to,
      subject,
      text: textBody,
      html: htmlBody,
    });
  }
}

export function makeEmailProvider(): EmailProvider {
  return env().EMAIL_PROVIDER === 'smtp' ? new SmtpEmailProvider() : new ConsoleEmailProvider();
}

export const EMAIL_PROVIDER = 'EMAIL_PROVIDER';
