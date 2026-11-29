import { z } from 'zod';

/**
 * Zod schemas — one validator per data file (BRD 24.1). An invalid file
 * stops seeding with a clear message.
 */
export const CategorySchema = z.object({
  key: z.string().min(2),
  nameEn: z.string().min(2),
  nameHi: z.string(),
  sortOrder: z.number().int().optional(),
  defaultResolutionHours: z.number().int().optional(),
  active: z.boolean().optional(),
});

export const RoleSchema = z.object({
  key: z.string().min(2),
  seedKey: z.string().optional(),
  name: z.string(),
  description: z.string().optional(),
  isProtected: z.boolean().optional(),
});

export const HouseholdSchema = z.object({
  seedKey: z.string(),
  houseNumber: z.string(),
  floor: z.string().optional(),
  isVacant: z.boolean().optional(),
  leaseEndsOffset: z.string().optional(), // relative spec
});

export const UserSchema = z.object({
  seedKey: z.string(),
  fullName: z.string(),
  phone: z.string().min(8),
  email: z.string().optional(),
  role: z.string(),
  status: z.string().default('ACTIVE'),
  language: z.string().default('EN'),
  uiLargeText: z.boolean().optional(),
  committeeDesignation: z.string().optional(),
  householdSeedKey: z.string().optional(),
  relationship: z.string().default('OWNER'),
  isPrimaryContact: z.boolean().optional(),
  intro: z.string().optional(),
  designation: z.string().optional(),
  phoneVisibility: z.string().optional(),
  houseHidden: z.boolean().optional(),
});

export const AnnouncementSchema = z.object({
  seedKey: z.string(),
  title: z.string(),
  body: z.string(),
  categoryKey: z.string().optional(),
  status: z.string().default('PUBLISHED'),
  isCritical: z.boolean().optional(),
  publishedOffset: z.string().optional(),
  scheduledOffset: z.string().optional(),
  expiresOffset: z.string().optional(),
  pinned: z.boolean().optional(),
  requiresAcknowledgement: z.boolean().optional(),
  audience: z.union([
    z.object({ type: z.literal('ALL') }),
    z.object({ type: z.literal('HOUSEHOLDS'), householdSeedKeys: z.array(z.string()) }),
    z.object({ type: z.literal('ROLES'), roleKeys: z.array(z.string()) }),
  ]).optional(),
});

export const validateOrThrow = <T>(schema: z.ZodType<T>, value: unknown, label: string): T => {
  const res = schema.safeParse(value);
  if (!res.success) {
    const problem = res.error.issues.slice(0, 5).map((i) => `  - ${i.path.join('.') || label}: ${i.message}`).join('\n');
    throw new Error(`Invalid seed data in ${label}:\n${problem}`);
  }
  return res.data;
};