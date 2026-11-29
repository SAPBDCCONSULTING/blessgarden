import { Inject, Injectable } from '@nestjs/common';
import { User } from '@prisma/client';
import { PrismaService } from '../../database/prisma.module';
import { RateLimitService } from '../../common/security/rate-limit.service';
import { SessionLoader, hashSessionToken } from '../../common/security/session-loader';
import { ApiError } from '../../common/http-errors';
import { logger } from '../../common/logger';
import { hmacHex, randomDigits, randomToken } from '../../common/utils/id';
import { normalizePhone, PhoneError, redactPhone } from '../../common/utils/phone';
import { env } from '../../config/env';
import {
  ADMIN_SESSION_TTL_MS,
  RESIDENT_SESSION_TTL_MS,
  UserContext,
} from '../../common/user-context';
import { OTP_PROVIDER, OtpProvider } from '../../integrations/sms/otp-providers';
import { signPhoneToken } from '../../common/security/cookies';

export type VerifyOutcome =
  | { status: 'authenticated'; token: string; ttlMs: number; user: UserContext; sessionId: string }
  | { status: 'registration'; registrationToken: string }
  | { status: 'pending' }
  | { status: 'rejected' }
  | { status: 'inactive' };

/**
 * Mobile OTP login (BRD 4.1): 6-digit codes, hashed storage, 5-minute
 * expiry, single use, at most 5 verification attempts per code, 30-second
 * re-request cooldown, max 5 OTP requests per number per hour, per-IP
 * limits and a 15-minute lockout after repeated failures. Responses never
 * reveal whether a number is registered.
 */
@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private limiter: RateLimitService,
    private sessionLoader: SessionLoader,
    @Inject(OTP_PROVIDER) private otp: OtpProvider,
  ) {}

  private extraCodes() {
    return env().EXTRA_COUNTRY_CODES.split(',').filter(Boolean);
  }

  async requestOtp(phoneRaw: string, ip: string): Promise<{ expiresInSec: number }> {
    let phone: string;
    try {
      phone = normalizePhone(phoneRaw, this.extraCodes());
    } catch (err) {
      if (err instanceof PhoneError) throw ApiError.badRequest(err.message);
      throw err;
    }

    const perNumber = this.limiter.check(`otp:num:${phone}`, 5, 3_600_000);
    if (!perNumber.allowed) throw ApiError.rateLimited(perNumber.retryAfterMs);
    const perIp = this.limiter.check(`otp:ip:${ip}`, 15, 3_600_000);
    if (!perIp.allowed) throw ApiError.rateLimited(perIp.retryAfterMs);

    const latest = await this.prisma.otpChallenge.findFirst({
      where: { phone },
      orderBy: { createdAt: 'desc' },
    });
    if (latest) {
      const since = Date.now() - latest.createdAt.getTime();
      if (since < 30_000) throw ApiError.rateLimited(30_000 - since); // cooldown
    }

    const existing = await this.prisma.user.findUnique({
      where: { phone },
      select: { isSeedAccount: true },
    });

    // BRD 4.1: production SMS must never be sent to seed-account placeholder
    // numbers — they could belong to real people.
    if (existing?.isSeedAccount && this.otp.name === 'sms') {
      logger.warn('otp.seed-refused', { to: redactPhone(phone) });
      throw ApiError.badRequest('This number cannot receive OTP messages.');
    }

    const code = randomDigits(6);
    await this.prisma.otpChallenge.create({
      data: {
        phone,
        codeHash: hmacHex(`${phone}:${code}`, env().SESSION_SECRET),
        expiresAt: new Date(Date.now() + 5 * 60_000),
        ip,
      },
    });

    if (this.otp.name !== 'fixed') {
      await this.otp.sendOtp(phone, code);
    }
    logger.info('otp.request', { to: redactPhone(phone), provider: this.otp.name });
    return { expiresInSec: 300 };
  }

  async verifyOtp(phoneRaw: string, code: string, ip?: string, userAgent?: string): Promise<VerifyOutcome> {
    let phone: string;
    try {
      phone = normalizePhone(phoneRaw, this.extraCodes());
    } catch (err) {
      if (err instanceof PhoneError) throw ApiError.badRequest(err.message);
      throw err;
    }

    // 15-minute lockout after repeated failures (BRD 4.1). The lock is
    // activated only after a failure; probing must not extend it.
    const lock = this.limiter.peek(`otp:lock:${phone}`, 1, 15 * 60_000);
    if (!lock.allowed) throw ApiError.rateLimited(lock.retryAfterMs ?? 15 * 60_000);

    const challenge = await this.prisma.otpChallenge.findFirst({
      where: { phone, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    const fresh = !!challenge && challenge.expiresAt.getTime() > Date.now();
    const user = await this.prisma.user.findUnique({ where: { phone } });

    let matches = false;
    if (env().OTP_PROVIDER === 'fixed' && user?.isSeedAccount) {
      matches = code === env().DEV_FIXED_OTP; // development/demo path
    } else if (fresh && challenge) {
      matches = constantTimeEqual(hmacHex(`${phone}:${code}`, env().SESSION_SECRET), challenge.codeHash);
    }

    if (!matches) {
      const failures = this.limiter.check(`otp:fail:${phone}`, 5, 15 * 60_000);
      if (!failures.allowed) {
        this.limiter.check(`otp:lock:${phone}`, 1, 15 * 60_000); // activate lockout
        throw ApiError.rateLimited(failures.retryAfterMs ?? 15 * 60_000);
      }
      if (fresh && challenge) {
        const consumed = challenge.attempts + 1 >= 5;
        await this.prisma.otpChallenge.update({
          where: { id: challenge.id },
          data: { attempts: challenge.attempts + 1, ...(consumed ? { consumedAt: new Date() } : {}) },
        });
      }
      throw ApiError.badRequest('That code is not right or has expired. Please try again.');
    }

    if (challenge) {
      await this.prisma.otpChallenge
        .update({ where: { id: challenge.id }, data: { consumedAt: new Date() } })
        .catch(() => undefined);
    }
    this.limiter.reset(`otp:fail:${phone}`);

    if (!user) {
      // Unknown number → registration path; the successful OTP is proof of
      // ownership. (No status leaked: failures are identical for all numbers.)
      return { status: 'registration', registrationToken: signPhoneToken(phone) };
    }

    switch (user.status) {
      case 'ACTIVE': {
        const created = await this.createSession(user, ip, userAgent);
        return {
          status: 'authenticated',
          token: created.token,
          ttlMs: created.ttlMs,
          user: created.context,
          sessionId: created.sessionId,
        };
      }
      case 'PENDING_APPROVAL':
      case 'INFORMATION_REQUESTED':
        return { status: 'pending' };
      case 'REJECTED':
        return { status: 'rejected' };
      case 'DEACTIVATED':
        // Telecom number recycling protection (BRD 4.1): a deactivated
        // account is never auto-reactivated by a new OTP login.
        logger.warn('otp.deactivated', { to: redactPhone(phone) });
        return { status: 'inactive' };
      default:
        return { status: 'inactive' };
    }
  }

  /**
   * Re-verification for sensitive administrative actions (BRD 4.1): OTP on
   * the signed-in user's own number refreshes verifiedAt on the current
   * session instead of creating a new one.
   */
  async reVerify(user: UserContext, phoneRaw: string, code: string, ip: string | undefined, currentSessionId: string) {
    let phone: string;
    try {
      phone = normalizePhone(phoneRaw, this.extraCodes());
    } catch (err) {
      if (err instanceof PhoneError) throw ApiError.badRequest(err.message);
      throw err;
    }
    if (phone !== user.phone) {
      throw ApiError.badRequest('Verify the mobile number of the account you are signed in with.');
    }
    const result = await this.verifyOtp(phoneRaw, code, ip);
    if (result.status !== 'authenticated') throw ApiError.badRequest('Verification failed.');
    // Discard the extra session created by verifyOtp and mark verification
    // on the session the admin is currently using.
    await this.prisma.session
      .update({ where: { id: result.sessionId }, data: { revokedAt: new Date() } })
      .catch(() => undefined);
    await this.prisma.session
      .update({ where: { id: currentSessionId }, data: { verifiedAt: new Date(), lastSeenAt: new Date() } })
      .catch(() => undefined);
    return { verified: true };
  }

  async createSession(user: Pick<User, 'id'>, ip?: string, userAgent?: string) {
    const roleRow = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { roles: { select: { key: true } } },
    });
    const isAdmin =
      roleRow?.roles.some((r) => r.key === 'super_admin' || r.key === 'committee_admin') ?? false;

    const token = randomToken(32);
    const ttl = isAdmin ? ADMIN_SESSION_TTL_MS : RESIDENT_SESSION_TTL_MS;
    const session = await this.prisma.session.create({
      data: {
        tokenHash: hashSessionToken(token),
        userId: user.id,
        isAdmin,
        ip,
        userAgent,
        expiresAt: new Date(Date.now() + ttl),
        verifiedAt: new Date(),
      },
    });
    await this.prisma.user
      .update({ where: { id: user.id }, data: { lastLoginAt: new Date() } })
      .catch(() => undefined);

    const loaded = await this.sessionLoader.load(token);
    if (!loaded) throw ApiError.unavailable('Could not create a session. Please try again.');

    return { token, sessionId: session.id, context: loaded.user, ttlMs: ttl };
  }

  async logout(token?: string, sessionId?: string) {
    if (token) {
      await this.prisma.session.updateMany({
        where: { tokenHash: hashSessionToken(token), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    if (sessionId) {
      await this.prisma.session
        .update({ where: { id: sessionId }, data: { revokedAt: new Date() } })
        .catch(() => undefined);
    }
    return { ok: true };
  }

  async listSessions(userId: string) {
    return this.prisma.session.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { lastSeenAt: 'desc' },
      select: {
        id: true,
        isAdmin: true,
        userAgent: true,
        ip: true,
        createdAt: true,
        lastSeenAt: true,
        expiresAt: true,
      },
    });
  }

  async revokeSession(userId: string, sessionId: string) {
    const session = await this.prisma.session.findUnique({ where: { id: sessionId } });
    if (!session || session.userId !== userId) throw ApiError.notFound('Session');
    await this.prisma.session.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });
    return { ok: true };
  }

  async revokeAllSessions(userId: string) {
    await this.sessionLoader.revokeAllForUser(userId);
    return { ok: true };
  }
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

