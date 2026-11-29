import { Injectable } from '@nestjs/common';
import { Prisma, HouseholdRelationship } from '@prisma/client';
import { PrismaService } from '../../database/prisma.module';
import { ApiError } from '../../common/http-errors';
import { audit } from '../../common/audit-helpers';
import { UserContext } from '../../common/user-context';

/** Household management (BRD 4.5, 15.3). */
@Injectable()
export class HouseholdsService {
  constructor(private prisma: PrismaService) {}

  list(filters: { q?: string; vacant?: boolean }) {
    const where: Prisma.HouseholdWhereInput = {};
    if (filters.q) where.OR = [{ houseNumber: { contains: filters.q, mode: 'insensitive' } }];
    if (filters.vacant !== undefined) where.isVacant = filters.vacant;
    return this.prisma.household.findMany({
      where,
      orderBy: { houseNumber: 'asc' },
      include: {
        members: { where: { leftAt: null }, include: { user: { select: { id: true, fullName: true, status: true } } } },
        emergencyContact: true,
      },
    });
  }

  async get(id: string) {
    const household = await this.prisma.household.findUnique({
      where: { id },
      include: {
        members: { include: { user: { select: { id: true, fullName: true, phone: true, email: true, status: true } } } },
        membershipHistory: { orderBy: { at: 'desc' }, take: 50 },
        emergencyContact: true,
        complaintInvolves: { select: { id: true, title: true, status: true } },
      },
    });
    if (!household) throw ApiError.notFound('Household');
    return household;
  }

  async create(admin: UserContext, data: { houseNumber: string; floor?: string; notes?: string }) {
    const dup = await this.prisma.household.findFirst({
      where: { houseNumber: data.houseNumber, floor: data.floor ?? null },
    });
    if (dup) throw ApiError.conflict('A household with this unit already exists.');
    const household = await this.prisma.household.create({
      data: { houseNumber: data.houseNumber.trim(), floor: data.floor?.trim() || undefined, notes: data.notes },
    });
    await audit(this.prisma, {
      action: 'household.create', byId: admin.id, byName: admin.fullName,
      targetType: 'Household', targetId: household.id,
      after: { houseNumber: household.houseNumber, floor: household.floor },
    });
    return household;
  }

  async update(
    admin: UserContext, id: string,
    patch: {
      notes?: string; isVacant?: boolean; leaseEndsAt?: string | null;
      emergencyContact?: { name?: string; phone?: string; relation?: string; note?: string } | null;
    },
  ) {
    const before = await this.prisma.household.findUnique({ where: { id } });
    if (!before) throw ApiError.notFound('Household');
    const data: Prisma.HouseholdUpdateInput = {};
    if (patch.notes !== undefined) data.notes = patch.notes;
    if (patch.isVacant !== undefined) data.isVacant = patch.isVacant;
    if (patch.leaseEndsAt !== undefined) data.leaseEndsAt = patch.leaseEndsAt ? new Date(patch.leaseEndsAt) : null;
    const updated = await this.prisma.household.update({ where: { id }, data });

    // Emergency contact is visible only to administrators (BRD 11.3).
    if (patch.emergencyContact !== undefined) {
      if (!patch.emergencyContact?.name) {
        await this.prisma.emergencyContact.deleteMany({ where: { householdId: id } });
      } else {
        const ec = patch.emergencyContact;
        await this.prisma.emergencyContact.upsert({
          where: { householdId: id },
          create: { householdId: id, name: ec.name ?? '', phone: ec.phone ?? '', relation: ec.relation, note: ec.note },
          update: { name: ec.name ?? '', phone: ec.phone ?? '', relation: ec.relation, note: ec.note },
        });
      }
    }
    await audit(this.prisma, {
      action: 'household.update', byId: admin.id, byName: admin.fullName,
      targetType: 'Household', targetId: id,
      after: { notes: updated.notes, isVacant: updated.isVacant, leaseEndsAt: updated.leaseEndsAt },
    });
    return updated;
  }

  async addMember(
    admin: UserContext, householdId: string,
    data: { userId: string; relationship: HouseholdRelationship; isPrimaryContact?: boolean },
  ) {
    const [household, user] = await Promise.all([
      this.prisma.household.findUnique({ where: { id: householdId } }),
      this.prisma.user.findUnique({ where: { id: data.userId } }),
    ]);
    if (!household) throw ApiError.notFound('Household');
    if (!user) throw ApiError.notFound('Resident');
    const existing = await this.prisma.householdMember.findFirst({ where: { userId: data.userId, leftAt: null } });
    if (existing && existing.householdId !== householdId) {
      throw ApiError.conflict('This resident already belongs to another household. Move them out first.');
    }
    const member = await this.prisma.$transaction(async (tx) => {
      if (data.isPrimaryContact) {
        await tx.householdMember.updateMany({ where: { householdId, leftAt: null }, data: { isPrimaryContact: false } });
      }
      return tx.householdMember.upsert({
        where: { householdId_userId: { householdId, userId: data.userId } },
        create: { householdId, userId: data.userId, relationship: data.relationship, isPrimaryContact: data.isPrimaryContact ?? false },
        update: { relationship: data.relationship, leftAt: null },
      });
    });
    await this.prisma.householdMembershipHistory.create({
      data: { householdId, userId: data.userId, userLabel: user.fullName, action: 'JOINED', detail: `relationship: ${data.relationship}`, changedById: admin.id },
    });
    await this.prisma.household.update({ where: { id: householdId }, data: { isVacant: false } });
    await audit(this.prisma, {
      action: 'household.member.add', byId: admin.id, byName: admin.fullName,
      targetType: 'Household', targetId: householdId, after: { userId: data.userId },
    });
    return member;
  }

  async removeMember(admin: UserContext, membershipId: string) {
    const member = await this.prisma.householdMember.findUnique({
      where: { id: membershipId }, include: { user: true },
    });
    if (!member) throw ApiError.notFound('Household membership');
    await this.prisma.householdMember.update({ where: { id: membershipId }, data: { leftAt: new Date(), isPrimaryContact: false } });
    await this.prisma.householdMembershipHistory.create({
      data: { householdId: member.householdId, userId: member.userId, userLabel: member.user.fullName, action: 'LEFT', changedById: admin.id },
    });
    await audit(this.prisma, {
      action: 'household.member.remove', byId: admin.id, byName: admin.fullName,
      targetType: 'Household', targetId: member.householdId, after: { userId: member.userId },
    });
    return { ok: true };
  }

  leasesEndingSoon(days = 45) {
    return this.prisma.household.findMany({
      where: { leaseEndsAt: { lte: new Date(Date.now() + days * 86_400_000), gte: new Date() } },
      orderBy: { leaseEndsAt: 'asc' },
      include: { members: { where: { leftAt: null }, include: { user: { select: { id: true, fullName: true, phone: true } } } } },
    });
  }
}
