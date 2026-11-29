import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.module';

export interface StoredFile {
  id: string;
  data: Buffer;
  thumb?: Buffer | null;
  mimeType?: string;
}

/**
 * StorageService interface (BRD 19.5): uploaded files live in PostgreSQL by
 * default. Another implementation (for example S3-compatible storage) can
 * be added later without touching feature modules — swap the provider in
 * files.module.ts.
 */
@Injectable()
export abstract class FileStorage {
  abstract put(file: { id: string; data: Buffer; thumb?: Buffer | null }): Promise<void>;
  abstract fetch(id: string): Promise<StoredFile | null>;
  abstract remove(id: string): Promise<void>;
}

@Injectable()
export class PrismaStorage extends FileStorage {
  constructor(private prisma: PrismaService) {
    super();
  }

  async put(file: { id: string; data: Buffer; thumb?: Buffer | null }): Promise<void> {
    await this.prisma.fileBlob.upsert({
      where: { fileId: file.id },
      create: { fileId: file.id, data: new Uint8Array(file.data), thumb: file.thumb ? new Uint8Array(file.thumb) : null },
      update: { data: new Uint8Array(file.data), thumb: file.thumb ? new Uint8Array(file.thumb) : null },
    });
  }

  async fetch(id: string): Promise<StoredFile | null> {
    const row = await this.prisma.fileBlob.findUnique({ where: { fileId: id } });
    if (!row) return null;
    return {
      id: row.fileId,
      data: Buffer.from(row.data),
      thumb: row.thumb ? Buffer.from(row.thumb) : null,
    };
  }

  async remove(id: string): Promise<void> {
    await this.prisma.fileBlob.delete({ where: { fileId: id } }).catch(() => undefined);
  }
}

