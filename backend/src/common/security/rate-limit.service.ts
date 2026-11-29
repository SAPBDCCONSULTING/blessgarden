import { Injectable, OnModuleDestroy } from '@nestjs/common';

/**
 * In-memory sliding-window rate limiter (BRD sections 4.1 and 23.1).
 * The design assumes one backend instance (BRD 20.7); rate limits therefore
 * live in process memory. Every key is namespaced by its call site.
 */
@Injectable()
export class RateLimitService implements OnModuleDestroy {
  private hits = new Map<string, number[]>();
  private sweep: ReturnType<typeof setInterval>;

  constructor() {
    this.sweep = setInterval(() => this.cleanup(), 5 * 60_000);
    if (typeof this.sweep.unref === 'function') this.sweep.unref();
  }

  onModuleDestroy() {
    clearInterval(this.sweep);
    this.hits.clear();
  }

  check(key: string, limit: number, windowMs: number): { allowed: boolean; retryAfterMs?: number } {
    const now = Date.now();
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) {
      this.hits.set(key, recent);
      return { allowed: false, retryAfterMs: recent[0] + windowMs - now };
    }
    recent.push(now);
    this.hits.set(key, recent);
    return { allowed: true };
  }

  /** Records a hit without failing (for logging counters). */
  note(key: string) {
    this.check(key, Number.MAX_SAFE_INTEGER, 60_000);
  }

  /** Same as check() but never records a hit (probe for active lockouts). */
  peek(key: string, limit: number, windowMs: number): { allowed: boolean; retryAfterMs?: number } {
    const now = Date.now();
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) {
      return { allowed: false, retryAfterMs: recent[0] + windowMs - now };
    }
    return { allowed: true };
  }

  reset(key: string) {
    this.hits.delete(key);
  }

  private cleanup() {
    const now = Date.now();
    for (const [key, arr] of this.hits) {
      const keep = arr.filter((t) => now - t < 6 * 3_600_000);
      if (keep.length === 0) this.hits.delete(key);
      else if (keep.length !== arr.length) this.hits.set(key, keep);
    }
  }
}
