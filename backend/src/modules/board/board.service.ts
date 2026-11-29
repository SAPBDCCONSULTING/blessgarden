import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.module';
import { ApiError } from '../../common/http-errors';
import { isPostingRestricted, UserContext } from '../../common/user-context';
import { isModeration } from '../community/posts.service';
import { NotificationsService } from '../notifications/notifications.service';

/** Neighbourhood board (BRD 10) — not an e-commerce platform. */
@Injectable()
export class BoardService {
  constructor(private prisma: PrismaService, private notifications: NotificationsService) {}

  list(filters: { type?: string; q?: string }) {
    const where: Prisma.MarketplaceListingWhereInput = { status: { in: ['ACTIVE', 'EXPIRED', 'COMPLETED'] } };
    if (filters.type) where.type = filters.type as never;
    if (filters.q) where.OR = [{ title: { contains: filters.q, mode: 'insensitive' } }, { description: { contains: filters.q, mode: 'insensitive' } }];
    return this.prisma.marketplaceListing.findMany({
      where, orderBy: { createdAt: 'desc' }, take: 100,
      include: { owner: { select: { id: true, fullName: true, profile: { select: { photoFileId: true } } } }, _count: { select: { responses: true } } },
    });
  }

  async get(user: UserContext, id: string) {
    const listing = await this.prisma.marketplaceListing.findUnique({
      where: { id }, include: { owner: { select: { id: true, fullName: true } }, responses: { orderBy: { createdAt: 'asc' }, take: 100 } },
    });
    if (!listing) throw ApiError.notFound('Listing');
    if (['HIDDEN', 'REMOVED'].includes(listing.status) && listing.ownerId !== user.id && !isModeration(user)) throw ApiError.notFound('Listing');
    const saved = await this.prisma.listingSave.findUnique({ where: { userId_listingId: { userId: user.id, listingId: id } } });
    return { ...listing, saved: !!saved };
  }

  async create(user: UserContext, data: { type: string; title: string; description: string; price?: number; categoryKey?: string; contactSharing: 'EVERYONE' | 'APPROVED_RESPONDERS' | 'HIDDEN'; fileIds?: string[] }) {
    if (isPostingRestricted(user)) throw ApiError.forbidden('You have been restricted from posting.');
    const category = data.categoryKey ? await this.prisma.listingCategory.findUnique({ where: { key: data.categoryKey } }) : null;
    const listing = await this.prisma.marketplaceListing.create({
      data: {
        ownerId: user.id, type: data.type as never, title: data.title.trim(), description: data.description.trim(),
        price: data.price ?? null, categoryId: category?.id ?? null, contactSharing: data.contactSharing,
        expiresAt: new Date(Date.now() + 30 * 86_400_000),
      },
    });
    if (data.fileIds?.length) {
      await this.prisma.fileObject.updateMany({ where: { id: { in: data.fileIds }, uploaderId: user.id }, data: { linkType: 'LISTING', linkId: listing.id } });
    }
    return listing;
  }

  async update(user: UserContext, id: string, data: Partial<{ title: string; description: string; price: number; contactSharing: 'EVERYONE' | 'APPROVED_RESPONDERS' | 'HIDDEN' }>) {
    const listing = await this.prisma.marketplaceListing.findUnique({ where: { id } });
    if (!listing || listing.ownerId !== user.id) throw ApiError.forbidden();
    return this.prisma.marketplaceListing.update({
      where: { id },
      data: {
        ...(data.title ? { title: data.title.trim() } : {}),
        ...(data.description ? { description: data.description.trim() } : {}),
        ...(data.price !== undefined ? { price: data.price } : {}),
        ...(data.contactSharing ? { contactSharing: data.contactSharing } : {}),
      },
    });
  }

  async complete(user: UserContext, id: string) {
    const listing = await this.prisma.marketplaceListing.findUnique({ where: { id } });
    if (!listing || listing.ownerId !== user.id) throw ApiError.forbidden();
    return this.prisma.marketplaceListing.update({ where: { id }, data: { status: 'COMPLETED' } });
  }

  async respond(user: UserContext, id: string, body: string) {
    const listing = await this.prisma.marketplaceListing.findUnique({ where: { id } });
    if (!listing || listing.status !== 'ACTIVE') throw ApiError.notFound('Listing');
    const response = await this.prisma.listingResponse.create({ data: { listingId: id, userId: user.id, body: body.trim() } });
    await this.notifications.create({
      userId: listing.ownerId, typeKey: 'board.response', title: 'New response on your listing',
      body: body.slice(0, 160), link: `/board/${id}`, entityType: 'MarketplaceListing', entityId: id,
      dedupeKey: `listing-response:${response.id}`,
    });
    return response;
  }

  async approveContact(user: UserContext, id: string, responseId: string) {
    const listing = await this.prisma.marketplaceListing.findUnique({ where: { id } });
    if (!listing || listing.ownerId !== user.id) throw ApiError.forbidden();
    await this.prisma.listingResponse.update({ where: { id: responseId }, data: { contactApproved: true } });
    return { ok: true };
  }

  async toggleSave(user: UserContext, id: string) {
    const existing = await this.prisma.listingSave.findUnique({ where: { userId_listingId: { userId: user.id, listingId: id } } });
    if (existing) {
      await this.prisma.listingSave.delete({ where: { id: existing.id } });
      return { saved: false };
    }
    await this.prisma.listingSave.create({ data: { userId: user.id, listingId: id } });
    return { saved: true };
  }

  myListings(user: UserContext) {
    return this.prisma.marketplaceListing.findMany({
      where: { ownerId: user.id }, orderBy: { createdAt: 'desc' }, include: { _count: { select: { responses: true } } }, take: 100,
    });
  }

  savedListings(user: UserContext) {
    return this.prisma.listingSave.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, include: { listing: true }, take: 100 });
  }

  // ----- admin / moderation -----
  adminList(status?: string) {
    return this.prisma.marketplaceListing.findMany({
      where: status ? { status: status as never } : {}, orderBy: { createdAt: 'desc' }, take: 300,
      include: { owner: { select: { id: true, fullName: true } } },
    });
  }

  async hide(user: UserContext, id: string, reason: string) {
    await this.prisma.marketplaceListing.update({ where: { id }, data: { status: 'HIDDEN', hiddenReason: reason } });
    await this.prisma.moderationAction.create({ data: { targetType: 'LISTING', targetId: id, action: 'HIDE', byId: user.id, reason } });
    return { ok: true };
  }

  async remove(user: UserContext, id: string, reason: string) {
    await this.prisma.marketplaceListing.update({ where: { id }, data: { status: 'REMOVED', hiddenReason: reason } });
    await this.prisma.moderationAction.create({ data: { targetType: 'LISTING', targetId: id, action: 'REMOVE', byId: user.id, reason } });
    return { ok: true };
  }

  async restore(user: UserContext, id: string) {
    await this.prisma.marketplaceListing.update({
      where: { id }, data: { status: 'ACTIVE', hiddenReason: null, expiresAt: new Date(Date.now() + 30 * 86_400_000) },
    });
    await this.prisma.moderationAction.create({ data: { targetType: 'LISTING', targetId: id, action: 'RESTORE', byId: user.id, reason: 'restored' } });
    return { ok: true };
  }

  /** Hourly expiry + renewal reminder (BRD 19.4). */
  async expireDue(): Promise<number> {
    const expired = await this.prisma.marketplaceListing.findMany({ where: { status: 'ACTIVE', expiresAt: { lte: new Date() } } });
    for (const l of expired) {
      await this.prisma.marketplaceListing.update({ where: { id: l.id }, data: { status: 'EXPIRED' } });
      await this.notifications.create({
        userId: l.ownerId, typeKey: 'board.response', title: 'Listing expired',
        body: `“${l.title}” has expired. Repost or mark it completed.`, link: `/board/${l.id}`,
        entityType: 'MarketplaceListing', entityId: l.id, dedupeKey: `listing-expired:${l.id}`,
      });
    }
    return expired.length;
  }
}