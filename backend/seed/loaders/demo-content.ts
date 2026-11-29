import { PrismaClient } from '@prisma/client';
import { readDemo } from '../config';
import { rel, makeSimplePdf } from '../util';
import { validateOrThrow, AnnouncementSchema } from '../schemas';

export async function loadAnnouncements(
  prisma: PrismaClient,
  householdIds: Map<string, string>,
  adminPhone?: string,
) {
  const rows = readDemo<unknown[]>('announcements');
  const admin = adminPhone ? await prisma.user.findUnique({ where: { phone: adminPhone } }) : null;
  const authorId = admin?.id ?? (await prisma.user.findFirst({ where: { status: 'ACTIVE' } }))?.id;
  for (const raw of rows) {
    const a = validateOrThrow(AnnouncementSchema, raw, 'announcements');
    const category = a.categoryKey ? await prisma.announcementCategory.findUnique({ where: { key: a.categoryKey } }) : null;
    const exists = await prisma.announcement.findUnique({ where: { seedKey: a.seedKey } });
    if (exists) continue;
    await prisma.announcement.create({
      data: {
        seedKey: a.seedKey,
        authorId: authorId ?? 'bootstrap',
        categoryId: category?.id ?? null,
        title: a.title,
        body: a.body,
        status: a.status as never,
        isCritical: a.isCritical ?? false,
        pinnedAt: a.pinned ? new Date() : null,
        publishedAt: a.status === 'PUBLISHED' ? rel(a.publishedOffset ?? 'now') : null,
        scheduledFor: rel(a.scheduledOffset ?? null),
        expiresAt: rel(a.expiresOffset ?? null),
        requiresAcknowledgement: a.requiresAcknowledgement ?? false,
        audiences: {
          create: a.audience
            ? a.audience.type === 'ALL'
              ? [{ audienceType: 'ALL' }]
              : a.audience.type === 'HOUSEHOLDS'
                ? a.audience.householdSeedKeys.map((hk) => ({ audienceType: 'HOUSEHOLDS' as const, householdId: householdIds.get(hk)! }))
                : a.audience.roleKeys.map((rk) => ({ audienceType: 'ROLES' as const, roleKey: rk }))
            : [{ audienceType: 'ALL' }],
        },
      },
    });
  }
}

export async function loadDocuments(prisma: PrismaClient) {
  const docs = readDemo<{ seedKey: string; title: string; description?: string; categoryKey?: string; visibility: string; paragraphs: string[] }[]>('documents');
  for (const d of docs) {
    const category = d.categoryKey ? await prisma.documentCategory.findUnique({ where: { key: d.categoryKey } }) : null;
    const exists = await prisma.document.findUnique({ where: { seedKey: d.seedKey } });
    if (exists) continue;
    const pdf = makeSimplePdf(d.title, d.paragraphs);
    const fileId = `demo-${d.seedKey}`;
    const doc = await prisma.document.create({
      data: {
        seedKey: d.seedKey,
        title: d.title,
        description: d.description,
        categoryId: category?.id ?? null,
        visibility: d.visibility as never,
        status: 'PUBLISHED',
        isSearchable: false,
      },
    });
    await prisma.fileObject.create({
      data: { id: fileId, fileName: `${d.seedKey}.pdf`, storageName: `${fileId}.pdf`, mimeType: 'application/pdf', sizeBytes: pdf.byteLength, kind: 'DOCUMENT', sha256: 'demo', linkType: 'DOCUMENT', linkId: doc.id },
    }).catch(() => undefined);
    await prisma.fileBlob.create({ data: { fileId, data: new Uint8Array(pdf) } }).catch(() => undefined);
    const version = await prisma.documentVersion.create({ data: { documentId: doc.id, version: 1, fileId } });
    await prisma.document.update({ where: { id: doc.id }, data: { currentVersionId: version.id } });
  }
}

export async function loadContacts(prisma: PrismaClient) {
  const contacts = readDemo<{ name: string; category: string; phone: string; notes?: string; trustLabel: string }[]>('useful-contacts');
  for (const c of contacts) {
    const seedKey = `contact-${c.name.toLowerCase().replace(/\W+/g, '-')}`;
    const exists = await prisma.usefulContact.findFirst({ where: { seedKey } });
    if (exists) continue;
    await prisma.usefulContact.create({
      data: { seedKey, name: c.name, category: c.category, phone: c.phone, notes: c.notes, trustLabel: c.trustLabel as never, status: 'PUBLISHED' },
    });
  }
}