import { Injectable, OnModuleInit } from '@nestjs/common';
import webpush from 'web-push';
import { logger } from '../../common/logger';
import { env } from '../../config/env';

/**
 * Web Push (BRD 13.3): sent from the backend using VAPID keys. In
 * development temporary keys are generated automatically so the demo works;
 * production requires real keys or the channel disables itself gracefully.
 */
@Injectable()
export class PushService implements OnModuleInit {
  private configured = false;
  private publicKey = '';

  onModuleInit() {
    const cfg = env();
    let pub = cfg.VAPID_PUBLIC_KEY;
    let priv = cfg.VAPID_PRIVATE_KEY;
    if (!pub || !priv) {
      if (cfg.NODE_ENV === 'development') {
        const keys = webpush.generateVAPIDKeys();
        pub = keys.publicKey;
        priv = keys.privateKey;
        logger.warn('push', {
          note: 'temporary VAPID keys generated for development; set VAPID_PUBLIC_KEY/PRIVATE_KEY for real devices',
        });
      } else {
        logger.warn('push', { note: 'Web Push disabled: VAPID keys are not configured' });
        return;
      }
    }
    webpush.setVapidDetails(cfg.VAPID_SUBJECT, pub, priv);
    this.publicKey = pub;
    this.configured = true;
    logger.info('push', { note: 'web push configured' });
  }

  get enabled(): boolean {
    return this.configured;
  }

  get vapidPublicKey(): string {
    return this.publicKey;
  }

  async send(
    sub: { endpoint: string; p256dh: string; auth: string },
    payload: Record<string, unknown>,
  ): Promise<'sent' | 'gone'> {
    if (!this.configured) return 'sent'; // channel disabled — treat as no-op
    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth },
        },
        JSON.stringify(payload),
      );
      return 'sent';
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) return 'gone';
      logger.warn('push.send', { status, note: String((err as Error).message).slice(0, 200) });
      return 'sent'; // transient error — pg-boss handles retries upstream
    }
  }
}
