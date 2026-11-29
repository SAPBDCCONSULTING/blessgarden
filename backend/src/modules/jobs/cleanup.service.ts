import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.module';
import { FilesService } from '../files/files.service';
import { logger } from '../../common/logger';

/**
 * Daily maintenance (BRD 19.4, 23.4):
 *  - expired OTP records (24h)
 *  - stale sessions (expired/revoked, 7d)
 *  - orphan files (unlinked, 2 days)
 *  - AI debug content retention (30 days)
 *  - anonymise deactivated accounts (12 months)
 */
@Injectable()
export class CleanupService {
  constructor(
    private prisma: PrismaService,
    private files: FilesService,
  ) {}

  async run(): Promise<Record<string, number>> {
    const dayAgo = new Date(Date.now() - 24 * 3_600_000);
    const weekAgo = new Date(Date.now() - 7 * 86_400_000);
    const monthAgo = new Date(Date.now() - 30 * 86_400_000);
    const yearAgo = new Date(Date.now() - 365 * 86_400_000);

    const otps = await this.prisma.otpChallenge.deleteMany({ where: { createdAt: { lt: dayAgo } } });
    const sessions = await this.prisma.session.deleteMany({
      where: { OR: [{ revokedAt: { not: null } }, { expiresAt: { lt: weekAgo } }] },
    });
    const orphanFiles = await this.files.cleanupOrphans(2);
    const debug = await this.prisma.aIInteraction.updateMany({
      where: { createdAt: { lt: monthAgo } },
      data: { debugPrompt: null, debugResponse: null },
    });

    // Deactivated accounts are anonymised after 12 months (BRD 23.4).
    const deactivated = await this.prisma.user.findMany({
      where: { status: 'DEACTIVATED', updatedAt: { lt: yearAgo } },
      select: { id: true },
    });
    let anonymised = 0;
    for (const u of deactivated) {
      await this.prisma.user.update({
        where: { id: u.id },
        data: {
          fullName: 'Former resident',
          phone: `removed+${u.id.slice(-8)}@invalid`,
          email: null,
          profile: { update: { intro: null, designation: null, photoFileId: null, showInDirectory: false } },
        },
      });
      anonymised += 1;
    }

    logger.info('maintenance.cleanup', {
      otps: otps.count, sessions: sessions.count, orphanFiles, debugRows: debug.count, anonymised,
    });
    return { otps: otps.count, sessions: sessions.count, orphanFiles, debugRows: debug.count, anonymised };
  }
}