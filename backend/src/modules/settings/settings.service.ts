import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.module';
import { ApiError } from '../../common/http-errors';
import { logger } from '../../common/logger';

/**
 * Community settings singleton + editable category catalogs (BRD 15.11).
 * Post, announcement, complaint, complaint-location, activity, listing and
 * document categories live in the database and are editable by admins —
 * never hardcoded.
 */
export type CategoryType =
  | 'post'
  | 'announcement'
  | 'complaint'
  | 'complaint-location'
  | 'activity'
  | 'listing'
  | 'document';

export interface CategoryData {
  key: string;
  nameEn: string;
  nameHi: string;
  sortOrder?: number;
  active?: boolean;
  defaultResolutionHours?: number;
}

type CatDelegate =
  | Prisma.PostCategoryDelegate
  | Prisma.AnnouncementCategoryDelegate
  | Prisma.ComplaintCategoryDelegate
  | Prisma.ComplaintLocationDelegate
  | Prisma.ActivityCategoryDelegate
  | Prisma.ListingCategoryDelegate
  | Prisma.DocumentCategoryDelegate;

@Injectable()
export class SettingsService {
  constructor(private prisma: PrismaService) {}

  async getSettings() {
    let row = await this.prisma.communitySettings.findUnique({ where: { id: 1 } });
    if (!row) {
      row = await this.prisma.communitySettings.create({ data: { id: 1 } });
      logger.info('settings', { note: 'community settings created with defaults' });
    }
    return row;
  }

  async publicInfo() {
    const s = await this.getSettings();
    return {
      name: s.name,
      description: s.description,
      contactEmail: s.contactEmail,
      contactPhone: s.contactPhone,
      grievanceContact: s.grievanceContact,
      unitFormat: s.unitFormat,
      smallGroupMinCount: s.smallGroupMinCount,
    };
  }

  async update(byId: string, patch: Record<string, unknown>) {
    await this.getSettings();
    const allowed = [
      'name', 'description', 'contactEmail', 'contactPhone',
      'unitFormat', 'registrationEnabled', 'requireInvite',
      'moderationReportThreshold', 'smallGroupMinCount',
      'defaultSlaHours', 'digestRequiresReview', 'grievanceContact',
    ];
    const data: Record<string, unknown> = {};
    for (const k of allowed) if (k in patch) data[k] = patch[k];
    if (Object.keys(data).length === 0) throw ApiError.badRequest('Nothing to update.');
    return this.prisma.communitySettings.update({
      where: { id: 1 },
      data: { ...data, updatedById: byId },
    });
  }

  categories(type: CategoryType): CatDelegate {
    switch (type) {
      case 'post': return this.prisma.postCategory;
      case 'announcement': return this.prisma.announcementCategory;
      case 'complaint': return this.prisma.complaintCategory;
      case 'complaint-location': return this.prisma.complaintLocation;
      case 'activity': return this.prisma.activityCategory;
      case 'listing': return this.prisma.listingCategory;
      case 'document': return this.prisma.documentCategory;
    }
  }

  listCategories(type: CategoryType) {
    return (this.categories(type) as unknown as {
      findMany: (a: { orderBy: unknown }) => Promise<unknown>;
    }).findMany({ orderBy: { sortOrder: 'asc' } as never });
  }

  async createCategory(type: CategoryType, dto: CategoryData) {
    if (!dto.key || !/^[a-z0-9-]{2,40}$/.test(dto.key)) {
      throw ApiError.badRequest('Category key must be lowercase letters, digits or dashes.');
    }
    const isLocation = type === 'complaint-location';
    const data: Record<string, unknown> & { key: string } = {
      key: dto.key,
      nameEn: dto.nameEn,
      nameHi: isLocation ? undefined : dto.nameHi ?? dto.nameEn,
      sortOrder: dto.sortOrder ?? 0,
      active: dto.active ?? true,
    };
    if (isLocation) delete data.nameHi;
    if (type === 'complaint') data.defaultResolutionHours = dto.defaultResolutionHours ?? 72;
    const model = this.categories(type) as unknown as {
      create: (a: { data: Record<string, unknown> }) => Promise<unknown>;
      findMany: (a: { where?: Record<string, unknown> }) => Promise<{ key: string }[]>;
    };
    const existing = await model.findMany({ where: {} });
    if (existing.some((c) => c.key === dto.key)) {
      throw ApiError.conflict(`A category with key "${dto.key}" already exists.`);
    }
    return model.create({ data });
  }

  async updateCategory(type: CategoryType, key: string, dto: Partial<CategoryData>) {
    const data: Record<string, unknown> = {};
    if (dto.nameEn !== undefined) data.nameEn = dto.nameEn;
    if (dto.nameHi !== undefined && type !== 'complaint-location') data.nameHi = dto.nameHi;
    if (dto.sortOrder !== undefined) data.sortOrder = dto.sortOrder;
    if (dto.active !== undefined) data.active = dto.active;
    if (dto.defaultResolutionHours !== undefined && type === 'complaint') {
      data.defaultResolutionHours = dto.defaultResolutionHours;
    }
    if (Object.keys(data).length === 0) throw ApiError.badRequest('Nothing to update.');
    const model = this.categories(type) as unknown as {
      update: (a: { where: { key: string }; data: Record<string, unknown> }) => Promise<unknown>;
    };
    return model.update({ where: { key }, data });
  }

  /**
   * Deleting referenced categories would break records, so they are
   * deactivated instead (BRD: categories editable by admins).
   */
  async deleteCategory(type: CategoryType, key: string) {
    const count = await this.countReferences(type, key);
    if (count > 0) {
      await this.updateCategory(type, key, { active: false });
      return { deactivated: true, referencedBy: count };
    }
    const model = this.categories(type) as unknown as {
      delete: (a: { where: { key: string } }) => Promise<unknown>;
    };
    await model.delete({ where: { key } });
    return { deleted: true };
  }

  private async countReferences(type: CategoryType, key: string): Promise<number> {
    const where = { category: { key } };
    switch (type) {
      case 'post': return this.prisma.communityPost.count({ where });
      case 'announcement': return this.prisma.announcement.count({ where });
      case 'complaint': return this.prisma.complaint.count({ where });
      case 'complaint-location': return this.prisma.complaint.count({ where: { location: { key } } });
      case 'activity': return this.prisma.activity.count({ where });
      case 'listing': return this.prisma.marketplaceListing.count({ where });
      case 'document': return this.prisma.document.count({ where });
      default: return 0;
    }
  }
}
