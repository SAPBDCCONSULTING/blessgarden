import { Injectable } from '@nestjs/common';
import { FileObject } from '@prisma/client';
import { ApiError } from '../../common/http-errors';
import { UserContext } from '../../common/user-context';
import { PrismaService } from '../../database/prisma.module';
import { FileStorage } from './file-storage';

/**
 * Per-module download permissions (BRD 23.2): every file download goes
 * through this service, which checks the record the file is linked to.
 * There are no public file URLs.
 */
@Injectable()
export class FileAccessService {
  constructor(
    private prisma: PrismaService,
    private storage: FileStorage,
  ) {}

  async canView(file: FileObject, user: UserContext | undefined): Promise<boolean> {
    if (!user) return false;
    if (file.linkType === null) return file.uploaderId === user.id;

    switch (file.linkType) {
      case 'PROFILE': {
        if (file.uploaderId === user.id || user.isCommitteeAdmin || user.isSuperAdmin) return true;
        const profile = await this.prisma.residentProfile.findUnique({
          where: { userId: file.linkId ?? '' },
        });
        if (!profile) return false;
        return profile.photoVisibility === 'EVERYONE' && profile.showInDirectory;
      }
      case 'POST': {
        const post = await this.prisma.communityPost.findUnique({ where: { id: file.linkId ?? '' } });
        if (!post) return false;
        if (post.status === 'PUBLISHED') return true;
        return this.isModerationLike(post.authorId, user);
      }
      case 'COMPLAINT': {
        const complaint = await this.prisma.complaint.findUnique({ where: { id: file.linkId ?? '' } });
        if (!complaint) return false;
        // Conflict of interest: an admin whose household is involved still
        // sees their own report, nothing else changes.
        if (complaint.visibility === 'PRIVATE') {
          return complaint.reporterId === user.id || user.permissionKeys.has('complaints.viewAll');
        }
        return true;
      }
      case 'ACTIVITY':
        return true; // activity photos are visible to all approved residents
      case 'LISTING': {
        const listing = await this.prisma.marketplaceListing.findUnique({
          where: { id: file.linkId ?? '' },
        });
        if (!listing) return false;
        if (['ACTIVE', 'EXPIRED', 'COMPLETED'].includes(listing.status)) return true;
        return this.isModerationLike(listing.ownerId, user);
      }
      case 'DOCUMENT': {
        const version = await this.prisma.documentVersion.findUnique({
          where: { fileId: file.id },
          include: { document: true },
        });
        if (!version || version.document.status !== 'PUBLISHED') return false;
        if (version.document.visibility === 'COMMITTEE_ONLY') {
          return user.isCommitteeAdmin || user.isSuperAdmin;
        }
        return true;
      }
      default:
        return false;
    }
  }

  private isModerationLike(ownerId: string, user: UserContext): boolean {
    return (
      ownerId === user.id ||
      user.isModerator ||
      user.isCommitteeAdmin ||
      user.isSuperAdmin
    );
  }

  async fetchForDownload(id: string, user: UserContext | undefined) {
    const file = await this.prisma.fileObject.findUnique({ where: { id } });
    if (!file) throw ApiError.notFound('File');
    if (!(await this.canView(file, user))) throw ApiError.forbidden('You cannot view this file.');
    const blob = await this.storage.fetch(id);
    if (!blob) throw ApiError.notFound('File');
    return { file, data: blob.data };
  }

  async fetchThumbnail(id: string, user: UserContext | undefined) {
    const file = await this.prisma.fileObject.findUnique({ where: { id } });
    if (!file) throw ApiError.notFound('File');
    if (!(await this.canView(file, user))) throw ApiError.forbidden();
    const blob = await this.storage.fetch(id);
    if (!blob) throw ApiError.notFound('File');
    return { file, data: blob.thumb ?? blob.data };
  }
}
