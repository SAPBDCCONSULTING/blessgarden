import { PrismaClient } from '@prisma/client';
import { readReference } from '../config';
import { validateOrThrow, CategorySchema } from '../schemas';

type Cat = { key: string; nameEn: string; nameHi: string; sortOrder?: number; defaultResolutionHours?: number };

/**
 * Reference data seeding (BRD 24): roles, permissions, all category
 * catalogs, notification types, AI feature switches, emergency numbers and
 * the community settings singleton. Idempotent — matched by key, and
 * existing rows are never clobbered (admin customisations survive).
 */
export async function runReference(prisma: PrismaClient): Promise<void> {
  console.log('[seed:reference] loading reference data…');

  const roles = readReference<{ key: string; name: string; description?: string; isProtected?: boolean }[]>('roles');
  for (const r of roles) {
    await prisma.role.upsert({
      where: { key: r.key },
      create: { key: r.key, name: r.name, description: r.description, isProtected: r.isProtected ?? false },
      update: {},
    });
  }

  const perms = readReference<Record<string, string>>('permissions');
  for (const [key, description] of Object.entries(perms)) {
    await prisma.permission.upsert({ where: { key }, create: { key, description }, update: {} });
  }

  const rolePerms = readReference<Record<string, string[]>>('role-permissions');
  for (const [roleKey, permKeys] of Object.entries(rolePerms)) {
    const role = await prisma.role.findUnique({ where: { key: roleKey } });
    if (!role) continue;
    for (const pk of permKeys) {
      const p = await prisma.permission.findUnique({ where: { key: pk } });
      if (!p) continue;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: p.id } },
        create: { roleId: role.id, permissionId: p.id },
        update: {},
      });
    }
  }

  await upsertCategories(prisma, 'postCategory', readReference<Cat[]>('post-categories'));
  await upsertCategories(prisma, 'announcementCategory', readReference<Cat[]>('announcement-categories'));
  await upsertCategories(prisma, 'complaintCategory', readReference<Cat[]>('complaint-categories'));
  await upsertCategories(prisma, 'complaintLocation', readReference<Cat[]>('complaint-locations'));
  await upsertCategories(prisma, 'activityCategory', readReference<Cat[]>('activity-categories'));
  await upsertCategories(prisma, 'listingCategory', readReference<Cat[]>('listing-categories'));
  await upsertCategories(prisma, 'documentCategory', readReference<Cat[]>('document-categories'));

  const notifTypes = readReference<{ key: string; nameEn: string; nameHi: string; defaultPush?: boolean; defaultSms?: boolean; defaultEmail?: boolean; isCritical?: boolean; sortOrder?: number }[]>('notification-types');
  for (const t of notifTypes) {
    await prisma.notificationTypeRef.upsert({
      where: { key: t.key },
      create: {
        key: t.key, nameEn: t.nameEn, nameHi: t.nameHi,
        defaultPush: t.defaultPush ?? true, defaultSms: t.defaultSms ?? false,
        defaultEmail: t.defaultEmail ?? false, isCritical: t.isCritical ?? false, sortOrder: t.sortOrder ?? 0,
      },
      update: {},
    });
  }

  const aiFeatures = readReference<Record<string, boolean>>('ai-features');
  for (const [featureKey, enabled] of Object.entries(aiFeatures)) {
    await prisma.aIFeatureSetting.upsert({
      where: { featureKey },
      create: { featureKey, enabled },
      update: {},
    });
  }

  const emergency = readReference<{ label: string; phone: string; description?: string; isNational?: boolean; sortOrder?: number }[]>('emergency-numbers');
  for (const e of emergency) {
    const existing = await prisma.emergencyNumber.findFirst({ where: { label: e.label } });
    if (!existing) {
      await prisma.emergencyNumber.create({
        data: { label: e.label, phone: e.phone, description: e.description, isNational: e.isNational ?? true, sortOrder: e.sortOrder ?? 0 },
      });
    }
  }

  const settings = readReference<Record<string, unknown>>('community-settings');
  await prisma.communitySettings.upsert({
    where: { id: 1 },
    create: { id: 1, ...(settings as never) },
    update: { name: (settings.name as string) ?? undefined },
  });

  console.log('[seed:reference] reference data ready');
}

async function upsertCategories(
  prisma: PrismaClient,
  model: 'postCategory' | 'announcementCategory' | 'complaintCategory' | 'complaintLocation' | 'activityCategory' | 'listingCategory' | 'documentCategory',
  items: Cat[],
) {
  for (const raw of items) {
    const cat = validateOrThrow(CategorySchema, raw, model);
    const data: Record<string, unknown> = {
      key: cat.key, nameEn: cat.nameEn, nameHi: cat.nameHi, sortOrder: cat.sortOrder ?? 0,
    };
    if ('defaultResolutionHours' in cat && cat.defaultResolutionHours !== undefined) {
      data.defaultResolutionHours = cat.defaultResolutionHours;
    }
    const delegate = prisma[model] as unknown as {
      upsert: (a: { where: { key: string }; create: Record<string, unknown>; update: object }) => Promise<unknown>;
    };
    await delegate.upsert({ where: { key: cat.key }, create: data, update: {} });
  }
}