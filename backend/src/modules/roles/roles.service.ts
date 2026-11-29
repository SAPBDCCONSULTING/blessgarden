import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.module';
import { ApiError } from '../../common/http-errors';
import { audit } from '../../common/audit-helpers';
import { UserContext } from '../../common/user-context';

/**
 * Roles and permissions (BRD 3.3, 3.4, 15.4): permissions are named keys in
 * the database, mapped to roles. Super Admin can remap the mapping without
 * code changes. Protected roles (super_admin) can only be assigned by a
 * Super Admin.
 */
@Injectable()
export class RolesService {
  constructor(private prisma: PrismaService) {}

  listRoles() {
    return this.prisma.role.findMany({
      include: {
        _count: { select: { users: true, permissions: true } },
        permissions: { select: { permission: { select: { key: true, description: true } } } },
      },
      orderBy: { key: 'asc' },
    });
  }

  listPermissions() {
    return this.prisma.permission.findMany({ orderBy: { key: 'asc' } });
  }

  /** Replace the role assignment set of one user (sensitive action). */
  async assignRoles(admin: UserContext, userId: string, roleKeys: string[]): Promise<void> {
    const roles = await this.prisma.role.findMany({ where: { key: { in: roleKeys } } });
    if (roles.length !== new Set(roleKeys).size) {
      throw ApiError.badRequest('One of the selected roles does not exist.');
    }
    if (roleKeys.includes('super_admin') && !admin.isSuperAdmin) {
      throw ApiError.forbidden('Only a Super Admin can assign the Super Admin role.');
    }
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { roles: { select: { key: true } } },
    });
    if (!user) throw ApiError.notFound('Resident');

    let atLeastOneSuperAdminRemains = true;
    if (admin.isSuperAdmin) {
      const currentSupers = await this.prisma.user.count({
        where: { roles: { some: { key: 'super_admin' } }, status: 'ACTIVE' },
      });
      const losingSuper =
        user.roles.some((r) => r.key === 'super_admin') && !roleKeys.includes('super_admin');
      atLeastOneSuperAdminRemains = !losingSuper || currentSupers > 1;
    }
    if (!atLeastOneSuperAdminRemains) {
      throw ApiError.conflict('At least two Super Admins are recommended; keep at least one.');
    }

    const before = user.roles.map((r) => r.key);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { roles: { set: roles.map((r) => ({ id: r.id })) } },
      });
    });
    await audit(this.prisma, {
      action: 'user.roles.update',
      byId: admin.id,
      byName: admin.fullName,
      targetType: 'User',
      targetId: userId,
      before: { roles: before },
      after: { roles: roleKeys },
    });
  }

  /** Remap the permission set of a role (Super Admin only). */
  async updateRolePermissions(admin: UserContext, roleKey: string, permissionKeys: string[]) {
    const role = await this.prisma.role.findUnique({ where: { key: roleKey } });
    if (!role) throw ApiError.notFound('Role');
    const permissions = await this.prisma.permission.findMany({
      where: { key: { in: permissionKeys } },
    });
    if (permissions.length !== new Set(permissionKeys).size) {
      throw ApiError.badRequest('One of the permissions does not exist.');
    }
    const before = await this.prisma.rolePermission.findMany({
      where: { roleId: role.id },
      include: { permission: true },
    });
    await this.prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
      if (permissions.length > 0) {
        await tx.rolePermission.createMany({
          data: permissions.map((p) => ({ roleId: role.id, permissionId: p.id })),
        });
      }
    });
    await audit(this.prisma, {
      action: 'role.permissions.update',
      byId: admin.id,
      byName: admin.fullName,
      targetType: 'Role',
      targetId: role.id,
      before: { permissions: before.map((rp) => rp.permission.key) },
      after: { permissions: permissionKeys },
    });
    return { ok: true };
  }

  /** Warnings the dashboard shows when Super Admin setup is too thin. */
  async superAdminHealth() {
    const count = await this.prisma.user.count({
      where: { roles: { some: { key: 'super_admin' } }, status: 'ACTIVE' },
    });
    return { superAdmins: count, warning: count < 2 };
  }
}
