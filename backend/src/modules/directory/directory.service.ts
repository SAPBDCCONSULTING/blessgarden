import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.module';
import { ApiError } from '../../common/http-errors';
import { UserContext } from '../../common/user-context';
import { audienceChecker } from '../../common/directory-visibility';

/** Directory and useful information (BRD 11). */
@Injectable()
export class DirectoryService {
  constructor(private prisma: PrismaService) {}

  /** Resident directory with per-field visibility applied (BRD 11.1, 11.4). */
  async listResidents(user: UserContext) {
    const residents = await this.prisma.user.findMany({
      where: { status: 'ACTIVE' },
      include: {
        profile: true,
        householdMembers: {
          where: { leftAt: null },
          include: { household: { select: { houseNumber: true, floor: true } } },
        },
      },
      orderBy: { fullName: 'asc' },
      take: 400,
    });
    const visible = residents
      .filter((r) => r.profile?.showInDirectory !== false)
      .map((r) => {
        const p = r.profile;
        const m = r.householdMembers[0];
        return {
          id: r.id,
          fullName: r.fullName,
          houseLabel: m?.household
                ? audienceChecker.house(m.household, p, user)
                : null,
          phone: audienceChecker.contact(r, p, user),
          email: audienceChecker.email(r, p, user),
          photoFileId: audienceChecker.photo(p, user),
          intro: audienceChecker.intro(p, user),
          designation: audienceChecker.designation(r, p, user),
        };
      });
    return visible;
  }

  listContacts(user: UserContext, opts?: { category?: string; q?: string }) {
    const where: Prisma.UsefulContactWhereInput = { status: 'PUBLISHED' };
    if (opts?.category) where.category = opts.category;
    if (opts?.q) where.OR = [{ name: { contains: opts.q, mode: 'insensitive' } }, { category: { contains: opts.q, mode: 'insensitive' } }];
    return this.prisma.usefulContact.findMany({ where, orderBy: [{ category: 'asc' }, { sortOrder: 'asc' }], take: 300 });
  }

  async suggestContact(user: UserContext, data: { name: string; category: string; phone: string; notes?: string }) {
    const contact = await this.prisma.usefulContact.create({
      data: {
        name: data.name.trim(), category: data.category.trim(), phone: data.phone.trim(),
        notes: data.notes?.trim(), trustLabel: 'RESIDENT_RECOMMENDED', status: 'PENDING',
        suggestedById: user.id,
      },
    });
    return contact;
  }

  emergencyNumbers() {
    return this.prisma.emergencyNumber.findMany({ orderBy: [{ isNational: 'desc' }, { sortOrder: 'asc' }] });
  }

  /** Admins maintain local emergency numbers; national ones are pinned. */
  async upsertEmergencyNumber(admin: UserContext, data: { id?: string; label: string; phone: string; description?: string; isNational?: boolean; sortOrder?: number }) {
    if (data.id) {
      return this.prisma.emergencyNumber.update({
        where: { id: data.id },
        data: { label: data.label, phone: data.phone, description: data.description, isNational: data.isNational ?? false, sortOrder: data.sortOrder ?? 0 },
      });
    }
    return this.prisma.emergencyNumber.create({
      data: { label: data.label, phone: data.phone, description: data.description, isNational: data.isNational ?? false, sortOrder: data.sortOrder ?? 0 },
    });
  }

  async deleteEmergencyNumber(id: string) {
    await this.prisma.emergencyNumber.delete({ where: { id } });
    return { ok: true };
  }

  // ----- admin contact management (BRD 11.2) -----

  async adminContacts(status?: string) {
    return this.prisma.usefulContact.findMany({
      where: status ? { status: status as never } : {},
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      take: 400,
    });
  }

  async createContact(admin: UserContext, data: { name: string; category: string; phone: string; notes?: string; trustLabel: 'COMMUNITY_LISTED' | 'RESIDENT_RECOMMENDED' | 'VERIFIED_PROVIDER' }) {
    const existing = await this.prisma.usefulContact.findFirst({ where: { name: data.name, phone: data.phone, status: 'PUBLISHED' } });
    if (existing) throw ApiError.conflict('This contact already exists.');
    const contact = await this.prisma.usefulContact.create({
      data: {
        name: data.name.trim(), category: data.category.trim(), phone: data.phone.trim(),
        notes: data.notes?.trim(), trustLabel: data.trustLabel, status: 'PUBLISHED', reviewedById: admin.id,
      },
    });
    return contact;
  }

  async updateContact(id: string, data: Partial<{ name: string; category: string; phone: string; notes: string; trustLabel: 'COMMUNITY_LISTED' | 'RESIDENT_RECOMMENDED' | 'VERIFIED_PROVIDER' }>) {
    return this.prisma.usefulContact.update({ where: { id }, data });
  }

  async deleteContact(id: string) {
    await this.prisma.usefulContact.delete({ where: { id } });
    return { ok: true };
  }

  async approveSuggestion(admin: UserContext, id: string) {
    const contact = await this.prisma.usefulContact.update({
      where: { id }, data: { status: 'PUBLISHED', reviewedById: admin.id },
    });
    return contact;
  }

  suggestable() {
    return this.prisma.usefulContact.findMany({ where: { status: 'PENDING' }, orderBy: { createdAt: 'desc' } });
  }
}