import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.module';
import { ApiError } from '../../common/http-errors';
import { UserContext } from '../../common/user-context';
import { audit } from '../../common/audit-helpers';
import { EmbeddingsService } from '../ai/embeddings.service';

/** Documents and knowledge centre (BRD 12). */
@Injectable()
export class DocumentsService {
  constructor(
    private prisma: PrismaService,
    private embeddings: EmbeddingsService,
  ) {}

  list(user: UserContext, opts: { categoryKey?: string; q?: string }) {
    const committee = user.isCommitteeAdmin || user.isSuperAdmin;
    const where: Prisma.DocumentWhereInput = {
      status: 'PUBLISHED',
      visibility: committee ? undefined : 'EVERYONE',
    };
    if (opts.categoryKey) where.category = { key: opts.categoryKey };
    if (opts.q) where.OR = [{ title: { contains: opts.q, mode: 'insensitive' } }, { description: { contains: opts.q, mode: 'insensitive' } }];
    return this.prisma.document.findMany({
      where, orderBy: { updatedAt: 'desc' }, take: 200,
      include: { category: true, currentVersion: { include: { file: { select: { id: true, fileName: true, sizeBytes: true, mimeType: true } } } } },
    });
  }

  async get(user: UserContext, id: string) {
    const committee = user.isCommitteeAdmin || user.isSuperAdmin;
    const doc = await this.prisma.document.findUnique({
      where: { id },
      include: {
        category: true,
        versions: { orderBy: { version: 'desc' }, include: { file: { select: { id: true, fileName: true, sizeBytes: true, mimeType: true } } } },
      },
    });
    if (!doc || doc.status !== 'PUBLISHED') throw ApiError.notFound('Document');
    if (doc.visibility === 'COMMITTEE_ONLY' && !committee) throw ApiError.notFound('Document'); // no existence leak
    return doc;
  }

  async adminCreate(
    admin: UserContext,
    data: { title: string; description?: string; categoryKey?: string; visibility: 'EVERYONE' | 'COMMITTEE_ONLY'; fileId: string },
  ) {
    const category = data.categoryKey ? await this.prisma.documentCategory.findUnique({ where: { key: data.categoryKey } }) : null;
    const file = await this.prisma.fileObject.findUnique({ where: { id: data.fileId } });
    if (!file) throw ApiError.notFound('File');
    const doc = await this.prisma.document.create({
      data: {
        title: data.title.trim(),
        description: data.description?.trim(),
        categoryId: category?.id ?? null,
        visibility: data.visibility,
        uploadedById: admin.id,
      },
    });
    const version = await this.prisma.documentVersion.create({
      data: { documentId: doc.id, version: 1, fileId: file.id, createdById: admin.id },
    });
    await this.prisma.document.update({
      where: { id: doc.id },
      data: { currentVersionId: version.id },
    });
    await this.prisma.fileObject.update({ where: { id: file.id }, data: { linkType: 'DOCUMENT', linkId: doc.id } });
    await audit(this.prisma, {
      action: 'document.create', byId: admin.id, byName: admin.fullName,
      targetType: 'Document', targetId: doc.id, after: { title: doc.title },
    });
    // Extract text + build embeddings in the background (BRD 12.4).
    void this.embeddings.embedDocument(doc.id).catch(() => undefined);
    return doc;
  }

  async replace(admin: UserContext, docId: string, fileId: string, note?: string) {
    const doc = await this.prisma.document.findUnique({ where: { id: docId }, include: { versions: true } });
    if (!doc) throw ApiError.notFound('Document');
    const nextVersion = Math.max(...doc.versions.map((v) => v.version), 0) + 1;
    const version = await this.prisma.documentVersion.create({
      data: { documentId: docId, version: nextVersion, fileId, note, createdById: admin.id },
    });
    await this.prisma.document.update({ where: { id: docId }, data: { currentVersionId: version.id } });
    await this.prisma.fileObject.update({ where: { id: fileId }, data: { linkType: 'DOCUMENT', linkId: docId } });
    await audit(this.prisma, {
      action: 'document.replace', byId: admin.id, byName: admin.fullName,
      targetType: 'Document', targetId: docId, after: { version: nextVersion },
    });
    void this.embeddings.embedDocument(docId).catch(() => undefined);
    return version;
  }

  async adminUpdate(admin: UserContext, docId: string, data: { title?: string; description?: string; visibility?: 'EVERYONE' | 'COMMITTEE_ONLY'; status?: 'PUBLISHED' | 'ARCHIVED' }) {
    const updated = await this.prisma.document.update({ where: { id: docId }, data });
    await audit(this.prisma, {
      action: 'document.update', byId: admin.id, byName: admin.fullName,
      targetType: 'Document', targetId: docId,
    });
    return updated;
  }

  adminList(status?: string) {
    return this.prisma.document.findMany({
      where: status ? { status: status as never } : {},
      orderBy: { updatedAt: 'desc' },
      include: { category: true, currentVersion: { include: { file: { select: { id: true, fileName: true, mimeType: true } } } } },
    });
  }

  /** Background embed handler entry (documents.embed job). */
  async embedJob(docId: string) {
    return this.embeddings.embedDocument(docId);
  }
}