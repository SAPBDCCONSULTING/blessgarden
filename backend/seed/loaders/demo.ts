import { PrismaClient } from '@prisma/client';
import { readDemo } from '../config';
import { rel, mulberry32, pick } from '../util';
import { validateOrThrow, HouseholdSchema, UserSchema } from '../schemas';
import { loadAnnouncements, loadDocuments, loadContacts } from './demo-content';

/**
 * Demo data seeding (BRD 24.5): a fictional Gurugram block — 76 households,
 * about 120 residents, personas and realistic content with relative dates.
 * Demo data is refused in production (guarded by the CLI).
 */
export async function runDemo(prisma: PrismaClient): Promise<void> {
  console.log('[seed:demo] loading Gurugram block demo data…');

  const community = readDemo<{ name: string; description?: string }>('community');
  await prisma.communitySettings.update({
    where: { id: 1 },
    data: { name: community.name, description: community.description ?? undefined },
  });

  const households = readDemo<{ seedKey: string; houseNumber: string; floor?: string; isVacant?: boolean }[]>('households');
  const householdIds = new Map<string, string>();
  for (const h of households) {
    validateOrThrow(HouseholdSchema, h, 'households');
    const row = await prisma.household.upsert({
      where: { seedKey: h.seedKey },
      create: { seedKey: h.seedKey, houseNumber: h.houseNumber, floor: h.floor ?? null, isVacant: h.isVacant ?? false },
      update: {},
    });
    householdIds.set(h.seedKey, row.id);
  }
  const existingNumbers = new Set(households.map((h) => h.houseNumber.toUpperCase()));
  for (let i = 1; i <= 76; i++) {
    const hn = `C-${i}`;
    if (existingNumbers.has(hn)) continue;
    const seedKey = `h-${hn.toLowerCase()}`;
    const row = await prisma.household.upsert({
      where: { seedKey },
      create: { seedKey, houseNumber: hn, floor: null },
      update: {},
    });
    householdIds.set(seedKey, row.id);
  }

  // Persona users.
  const users = readDemo<unknown[]>('users');
  const personas = users.map((u) => validateOrThrow(UserSchema, u, 'users'));
  const namePools = readDemo<{ firstNames: string[]; lastNames: string[] }>('name-pools');
  const rand = mulberry32(42);

  const phoneToUser = new Map<string, string>();
  const adminPhone = personas.find((p) => p.role === 'committee_admin')?.phone;
  for (const u of personas) {
    const householdId = u.householdSeedKey ? householdIds.get(u.householdSeedKey) : null;
    const role = await prisma.role.findUnique({ where: { key: u.role } });
    const user = await prisma.user.upsert({
      where: { phone: u.phone },
      create: {
        seedKey: u.seedKey,
        isSeedAccount: true,
        fullName: u.fullName,
        phone: u.phone,
        email: u.email ?? null,
        language: u.language as never,
        uiLargeText: u.uiLargeText ?? false,
        status: u.status as never,
        committeeDesignation: u.committeeDesignation ?? null,
        profile: {
          create: {
            intro: u.intro ?? null,
            designation: u.designation ?? null,
            ...(u.phoneVisibility ? { phoneVisibility: u.phoneVisibility as never } : {}),
            showInDirectory: !u.houseHidden,
          },
        },
        roles: role ? { connect: { id: role.id } } : undefined,
      },
      update: { seedKey: u.seedKey, isSeedAccount: true },
    });
    phoneToUser.set(u.phone, user.id);
    if (householdId) {
      await prisma.householdMember.upsert({
        where: { householdId_userId: { householdId, userId: user.id } },
        create: {
          householdId, userId: user.id,
          relationship: u.relationship as never,
          isPrimaryContact: u.isPrimaryContact ?? false,
        },
        update: {},
      });
    }
    // Attach roles for an existing (bootstrap) account not created above.
    if (role) {
      await prisma.user.update({
        where: { id: user.id },
        data: { roles: { set: [{ id: role.id }] } },
      }).catch(() => undefined);
    }
  }

  // Lightweight residents across remaining households (BRD 24.5).
  for (const [, householdId] of householdIds) {
    const already = await prisma.householdMember.findFirst({ where: { householdId, leftAt: null } });
    if (already) continue;
    if (rand() > 0.35) continue;
    const first = pick(rand, namePools.firstNames);
    const last = pick(rand, namePools.lastNames);
    const phone = `+9198${String(10000000 + Math.floor(rand() * 89999999)).slice(0, 8)}`;
    const seedKey = `gen-${phone.slice(-8)}`;
    const role = await prisma.role.findUnique({ where: { key: 'resident' } });
    const user = await prisma.user.upsert({
      where: { seedKey },
      create: {
        seedKey, isSeedAccount: true, fullName: `${first} ${last}`, phone, status: 'ACTIVE',
        profile: { create: { showInDirectory: true } },
        roles: role ? { connect: { id: role.id } } : undefined,
      },
      update: {},
    });
    await prisma.householdMember.create({
      data: { householdId, userId: user.id, relationship: 'OWNER', isPrimaryContact: true },
    });
  }

  await loadAnnouncements(prisma, householdIds, adminPhone);
  await loadDocuments(prisma);
  await loadContacts(prisma);
  console.log('[seed:demo] demo data ready');
}