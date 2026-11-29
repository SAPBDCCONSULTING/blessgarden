import { Injectable } from '@nestjs/common';
import { FileLinkType, FileObject } from '@prisma/client';
import sharp from 'sharp';
import { randomToken, sha256Hex } from '../../common/utils/id';
import { safeFileName } from '../../common/utils/text';
import { ApiError } from '../../common/http-errors';
import { PrismaService } from '../../database/prisma.module';
import { env } from '../../config/env';
import { FileStorage } from './file-storage';

export interface UploadOptions {
  uploaderId: string;
  linkType?: FileLinkType;
  linkId?: string;
}

/**
 * Upload, processing and metadata (BRD 19.5, 23.2): images are validated by
 * content, re-encoded, resized to at most 1600px on the long side, EXIF/GPS
 * stripped and given a thumbnail; documents are limited to PDF/DOCX/XLSX.
 */
@Injectable()
export class FilesService {
  constructor(
    private prisma: PrismaService,
    private storage: FileStorage,
  ) {}

  async uploadImage(file: Express.Multer.File, opts: UploadOptions): Promise<FileObject> {
    const maxBytes = env().MAX_IMAGE_UPLOAD_MB * 1024 * 1024;
    if (file.size > maxBytes) {
      throw ApiError.payloadTooLarge(`Images must be smaller than ${env().MAX_IMAGE_UPLOAD_MB} MB.`);
    }
    try {
      const meta = await sharp(file.buffer, { failOn: 'error' }).metadata();
      if (!meta.format || !['jpeg', 'png', 'webp'].includes(meta.format)) {
        throw new Error('unsupported');
      }
    } catch {
      throw ApiError.unsupported('Images must be JPEG, PNG or WebP.');
    }

    const id = newFileId();
    const processed = await sharp(file.buffer)
      .rotate() // respects EXIF orientation, re-encode strips all metadata
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
    const thumb = await sharp(processed.data)
      .resize({ width: 400, height: 400, fit: 'cover' })
      .jpeg({ quality: 72 })
      .toBuffer();

    await this.storage.put({ id, data: processed.data, thumb });
    return this.prisma.fileObject.create({
      data: {
        id,
        uploaderId: opts.uploaderId,
        fileName: safeFileName(file.originalname),
        storageName: `${id}.jpg`,
        mimeType: 'image/jpeg',
        sizeBytes: processed.data.byteLength,
        kind: 'IMAGE',
        width: processed.info.width,
        height: processed.info.height,
        hasThumb: true,
        sha256: sha256Hex(processed.data.toString('base64')),
        linkType: opts.linkType ?? null,
        linkId: opts.linkId ?? null,
      },
    });
  }

  async uploadDocument(file: Express.Multer.File, opts: UploadOptions): Promise<FileObject> {
    const maxBytes = env().MAX_DOCUMENT_UPLOAD_MB * 1024 * 1024;
    if (file.size > maxBytes) {
      throw ApiError.payloadTooLarge(`Documents must be smaller than ${env().MAX_DOCUMENT_UPLOAD_MB} MB.`);
    }
    const mime = detectDocumentMime(file.buffer, file.originalname);
    if (!mime) throw ApiError.unsupported('Documents must be PDF, DOCX or XLSX.');
    const id = newFileId();
    await this.storage.put({ id, data: file.buffer });
    return this.prisma.fileObject.create({
      data: {
        id,
        uploaderId: opts.uploaderId,
        fileName: safeFileName(file.originalname),
        storageName: `${id}.${mime.ext}`,
        mimeType: mime.mimeType,
        sizeBytes: file.buffer.byteLength,
        kind: 'DOCUMENT',
        sha256: sha256Hex(file.buffer.toString('base64')),
        linkType: opts.linkType ?? null,
        linkId: opts.linkId ?? null,
      },
    });
  }

  async listMeta(ids: string[]) {
    if (ids.length === 0) return [];
    return this.prisma.fileObject.findMany({
      where: { id: { in: ids } },
      select: {
        id: true, fileName: true, mimeType: true, sizeBytes: true,
        kind: true, width: true, height: true, hasThumb: true,
      },
    });
  }

  /** Files removed by owner or moderator. */
  async remove(id: string, userId: string, isModeration: boolean) {
    const file = await this.prisma.fileObject.findUnique({ where: { id } });
    if (!file) throw ApiError.notFound('File');
    if (file.uploaderId !== userId && !isModeration) throw ApiError.forbidden();
    if (file.linkType === 'DOCUMENT') {
      throw ApiError.badRequest('Remove the document instead of the file.');
    }
    await this.storage.remove(id);
    await this.prisma.fileObject.delete({ where: { id } }).catch(() => undefined);
    return { ok: true };
  }

  /** Cleanup of unlinked files (used by the maintenance job). */
  async cleanupOrphans(olderThanDays = 2): Promise<number> {
    const cutoff = new Date(Date.now() - olderThanDays * 86_400_000);
    const orphans = await this.prisma.fileObject.findMany({
      where: { OR: [{ linkType: null }, { linkId: null }], createdAt: { lt: cutoff } },
      select: { id: true },
    });
    for (const o of orphans) {
      await this.storage.remove(o.id);
      await this.prisma.fileObject.delete({ where: { id: o.id } }).catch(() => undefined);
    }
    return orphans.length;
  }
}

function newFileId(): string {
  return randomToken(12);
}

function detectDocumentMime(buf: Buffer, name: string): { mimeType: string; ext: string } | null {
  const lower = name.toLowerCase();
  const head = buf.subarray(0, 4).toString('hex');
  if (buf.subarray(0, 4).toString('ascii') === '%PDF') {
    return { mimeType: 'application/pdf', ext: 'pdf' };
  }
  if (head === '504b0304' || head === '504b0506') {
    if (lower.endsWith('.docx')) {
      return { mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ext: 'docx' };
    }
    if (lower.endsWith('.xlsx')) {
      return { mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ext: 'xlsx' };
    }
  }
  return null;
}
