import { Injectable, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import PgBoss from 'pg-boss';
import { logger } from '../../common/logger';
import { env } from '../../config/env';

export type JobHandler = (data: Record<string, unknown>) => Promise<void>;

/**
 * Background jobs (BRD 19.4) run inside the backend process using pg-boss —
 * no Redis and no worker container (decision D6). Feature modules register
 * their own handlers here; this service owns the lifecycle, queue creation
 * and cron schedules. One backend instance is assumed; pg-boss guarantees
 * a job runs only once even if more instances are started later.
 */
@Injectable()
export class JobsService implements OnApplicationBootstrap, OnModuleDestroy {
  private boss?: PgBoss;
  private registered = new Map<string, JobHandler>();
  private createdQueues = new Set<string>();
  private started = false;

  async onApplicationBootstrap() {
    if (env().NODE_ENV === 'test') {
      logger.info('jobs', { note: 'job runner skipped in test environment' });
      return;
    }
    await this.start();
  }

  async onModuleDestroy() {
    if (this.boss) await this.boss.stop({ graceful: true, timeout: 5000 });
  }

  /** Feature modules call this from onModuleInit to attach their handlers. */
  register(name: string, handler: JobHandler) {
    this.registered.set(name, handler);
    // If the boss is already running (late modules), attach immediately.
    if (this.boss && !this.attached.has(name)) {
      void this.attach(name);
    }
  }
  private attached = new Set<string>();

  private async attach(name: string) {
    if (!this.boss) return;
    const handler = this.registered.get(name);
    if (!handler) return;
    await this.ensureQueue(name);
    try {
      await this.boss.work<Record<string, unknown>>(name, { batchSize: 5 }, async (jobs) => {
        for (const job of jobs) {
          try {
            await handler(job.data);
          } catch (err) {
            logger.error('jobs.handler', { name, err: String((err as Error)?.message ?? err) });
            throw err; // let pg-boss retry
          }
        }
      });
      this.attached.add(name);
    } catch (err) {
      logger.error('jobs.attach', { name, err: String((err as Error)?.message ?? err) });
    }
  }

  async start() {
    if (this.started) return;
    this.boss = new PgBoss({
      connectionString: env().DATABASE_URL,
      schema: 'pgboss',
      max: 4,
      migrate: true,
    });
    this.boss.on('error', (err) => logger.error('jobs.boss', { err: String(err?.message ?? err) }));
    await this.boss.start();
    this.started = true;
    for (const name of this.registered.keys()) {
      await this.attach(name);
    }
    await this.registerCronSchedules();
    logger.info('jobs', { queues: [...this.registered.keys()] });
  }

  private async ensureQueue(name: string) {
    if (!this.boss || this.createdQueues.has(name)) return;
    try {
      await this.boss.createQueue(name);
    } catch (err) {
      logger.debug('jobs.queue', { name, note: String((err as Error)?.message ?? err).slice(0, 120) });
    }
    this.createdQueues.add(name);
  }

  /** Enqueue one job (best effort; failures never break the main flow). */
  async send(name: string, data: Record<string, unknown> = {}, options?: { delaySeconds?: number }) {
    if (!this.boss || !this.started) {
      logger.warn('jobs.send', { name, note: 'job runner not started; dropping job' });
      return false;
    }
    await this.ensureQueue(name);
    const attachedHandler = this.registered.get(name);
    if (attachedHandler && !this.attached.has(name)) await this.attach(name);
    try {
      await this.boss.send(name, data, {
        startAfter: options?.delaySeconds ? options.delaySeconds + ' seconds' : undefined,
        priority: 1,
      });
      return true;
    } catch (err) {
      logger.error('jobs.send', { name, err: String((err as Error)?.message ?? err) });
      return false;
    }
  }

  /** Upsert a cron schedule for a queue. */
  async schedule(name: string, cron: string, data: Record<string, unknown> = {}) {
    if (!this.boss || !this.started) return;
    await this.ensureQueue(name);
    try {
      await this.boss.schedule(name, cron, data);
    } catch (err) {
      logger.debug('jobs.schedule', { name, cron, note: String((err as Error)?.message ?? err).slice(0, 120) });
    }
  }

  /**
   * The platform's recurring work (BRD 19.4):
   *  - every minute: publish scheduled announcements
   *  - hourly: expiry sweeps, RSVP reminders, complaint SLA sweep
   *  - daily at 03:00 IST: cleanup of OTPs, sessions, orphan files, AI debug
   *  - weekly Monday 08:00 IST: community digest draft
   */
  private async registerCronSchedules() {
    // Times are UTC in the DB; IST = UTC+5:30.
    await this.schedule(Jobs.PUBLISH_ANNOUNCEMENTS, '* * * * *');
    await this.schedule(Jobs.EXPIRE_ANNOUNCEMENTS, '0 * * * *');
    await this.schedule(Jobs.EXPIRE_LISTINGS, '0 * * * *');
    await this.schedule(Jobs.RSVP_REMINDERS, '0 * * * *');
    await this.schedule(Jobs.COMPLAINT_SLA_SWEEP, '0 * * * *');
    await this.schedule(Jobs.CLEANUP, '30 21 * * *'); // 03:00 IST
    await this.schedule(Jobs.DIGEST_WEEKLY, '30 2 * * 1'); // 08:00 IST Monday
  }
}

export const Jobs = {
  PUBLISH_ANNOUNCEMENTS: 'announcements.publish-due',
  EXPIRE_ANNOUNCEMENTS: 'announcements.expire',
  EXPIRE_LISTINGS: 'board.expire',
  RSVP_REMINDERS: 'activities.rsvp-reminders',
  COMPLAINT_SLA_SWEEP: 'complaints.sla-sweep',
  CLEANUP: 'maintenance.cleanup',
  DIGEST_WEEKLY: 'digest.weekly',
  EMBED_DOCUMENT: 'documents.embed',
  EMBED_POST: 'posts.embed',
  NOTIFY_PUSH: 'notify.push',
} as const;
