import { Injectable } from '@nestjs/common';
import crypto from 'crypto';
import { PrismaService } from '../../database/prisma.module';
import { chunkText } from '../../common/utils/text';
import { logger } from '../../common/logger';
import { env } from '../../config/env';
import { AiManager } from './ai.manager';

/**
 * Text extraction + embedding pipeline (BRD 12.4, 19.4): when a document is
 * published a background job extracts its text, splits it into chunks and
 * stores embeddings in PostgreSQL (pgvector). Scanned PDFs without text are
 * flagged as not searchable by AI. Vector columns are written with raw SQL
 * because Prisma declares them as unsupported types.
 */
@Injectable()
export class EmbeddingsService {
  private cachedVectorAvailable?: boolean;

  constructor(
    private prisma: PrismaService,
    private ai: AiManager,
  ) {}

  async isVectorAvailable(): Promise<boolean> {
    if (this.cachedVectorAvailable !== undefined) return this.cachedVectorAvailable;
    try {
      const rows = await this.prisma.$queryRaw<{ ok: number }[]>`
        SELECT 1 AS ok FROM pg_extension WHERE extname = 'vector'`;
      this.cachedVectorAvailable = rows.length > 0;
    } catch {
      this.cachedVectorAvailable = false;
    }
    if (!this.cachedVectorAvailable) {
      logger.warn('embeddings', { note: 'pgvector missing — semantic features switch off automatically' });
    }
    return this.cachedVectorAvailable;
  }

  async embedDocument(documentId: string): Promise<{ ok: boolean; note?: string }> {
    const doc = await this.prisma.document.findUnique({
      where: { id: documentId },
      include: { currentVersion: { include: { file: true } } },
    });
    if (!doc || !doc.currentVersion) return { ok: false, note: 'document missing' };

    const blob = await this.prisma.fileBlob.findUnique({
      where: { fileId: doc.currentVersion.fileId },
    });
    if (!blob) return { ok: false, note: 'file bytes missing' };

    let text = '';
    try {
      text = await extractTextFrom(Buffer.from(blob.data), doc.currentVersion.file.mimeType);
    } catch {
      text = '';
    }
    if (!text.trim()) {
      await this.prisma.document.update({
        where: { id: documentId },
        data: {
          isSearchable: false,
          searchNote: 'Could not extract text (a scanned PDF needs OCR, which is not configured).',
        },
      });
      return { ok: false, note: 'no-text' };
    }

    const chunks = chunkText(text, 1400, 150);
    const vectors = await this.ai.embed(chunks);
    await this.writeDocumentChunks(documentId, chunks, vectors);
    await this.prisma.document.update({
      where: { id: documentId },
      data: {
        isSearchable: true,
        searchNote: vectors ? null : 'Text extracted (semantic matching unavailable on this server).',
      },
    });
    return { ok: true };
  }

  async embedPost(postId: string): Promise<{ ok: boolean }> {
    const post = await this.prisma.communityPost.findUnique({ where: { id: postId } });
    if (!post || post.status !== 'PUBLISHED') return { ok: false };
    const chunks = chunkText(`${post.title}\n\n${post.body}`, 900, 120);
    const vectors = await this.ai.embed(chunks);
    await this.writePostChunks(postId, chunks, vectors);
    return { ok: true };
  }

  private async writeDocumentChunks(documentId: string, chunks: string[], vectors?: number[][] | null) {
    await this.prisma.documentChunk.deleteMany({ where: { documentId } });
    for (let i = 0; i < chunks.length; i++) {
      const id = crypto.randomUUID();
      await this.prisma.$executeRaw`
        INSERT INTO "DocumentChunk" ("id", "documentId", "chunkIndex", "content", "embedding", "createdAt")
        VALUES (${id}, ${documentId}, ${i}, ${chunks[i]},
          ${vectors ? toVectorLiteral(vectors[i]) : null}::vector, NOW())`;
    }
  }

  private async writePostChunks(postId: string, chunks: string[], vectors?: number[][] | null) {
    await this.prisma.postChunk.deleteMany({ where: { postId } });
    for (let i = 0; i < chunks.length; i++) {
      const id = crypto.randomUUID();
      await this.prisma.$executeRaw`
        INSERT INTO "PostChunk" ("id", "postId", "chunkIndex", "content", "embedding", "createdAt")
        VALUES (${id}, ${postId}, ${i}, ${chunks[i]},
          ${vectors ? toVectorLiteral(vectors[i]) : null}::vector, NOW())`;
    }
  }

  /**
   * Admin-triggered re-index (BRD 14.9): changing the embedding model
   * requires this job — it adjusts the column dimension and re-embeds every
   * document and post.
   */
  async reindexAll(): Promise<{ documents: number; posts: number }> {
    const dims = env().AI_EMBEDDING_DIMENSIONS;
    await this.ensureVectorDimensions(dims);

    const docs = await this.prisma.document.findMany({
      where: { status: 'PUBLISHED', currentVersion: { isNot: null } },
      select: { id: true },
    });
    for (const d of docs) {
      await this.embedDocument(d.id).catch((err) =>
        logger.warn('reindex.doc', { id: d.id, err: String(err?.message ?? err) }),
      );
    }
    const posts = await this.prisma.communityPost.findMany({
      where: { status: 'PUBLISHED' },
      select: { id: true },
    });
    for (const p of posts) {
      await this.embedPost(p.id).catch(() => undefined);
    }
    logger.info('reindex.done', { documents: docs.length, posts: posts.length });
    return { documents: docs.length, posts: posts.length };
  }

  private async ensureVectorDimensions(dims: number) {
    const meta = await this.prisma.aIFeatureSetting.findUnique({
      where: { featureKey: 'semantic_search' },
    });
    const currentDims = meta?.meta ? (JSON.parse(meta.meta).dims as number | undefined) : undefined;
    if (currentDims === dims) return;
    if (!(await this.isVectorAvailable())) return;

    await this.prisma.$executeRawUnsafe(
      `ALTER TABLE "DocumentChunk" ALTER COLUMN "embedding" TYPE vector(${dims})`,
    );
    await this.prisma.$executeRawUnsafe(
      `ALTER TABLE "PostChunk" ALTER COLUMN "embedding" TYPE vector(${dims})`,
    );
    await this.prisma.$executeRaw`UPDATE "DocumentChunk" SET "embedding" = NULL`;
    await this.prisma.$executeRaw`UPDATE "PostChunk" SET "embedding" = NULL`;
    await this.prisma.aIFeatureSetting.upsert({
      where: { featureKey: 'semantic_search' },
      create: { featureKey: 'semantic_search', enabled: true, meta: JSON.stringify({ dims }) },
      update: { meta: JSON.stringify({ dims }) },
    });
  }
}

/** pgvector literal: '[0.1,0.2]' — Prisma cannot bind the vector type. */
function toVectorLiteral(vector: number[]): string {
  return `[${vector.join(',')}]`;
}

/** Text extraction for PDF (unpdf) and DOCX/XLSX (fflate). */
async function extractTextFrom(buffer: Buffer, mimeType: string): Promise<string> {
  if (mimeType === 'application/pdf') {
    const { extractText, getDocumentProxy } = await import('unpdf');
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    const { text } = await extractText(pdf, { mergePages: true });
    return Array.isArray(text) ? text.join('\n') : text;
  }
  if (mimeType.startsWith('text/')) return buffer.toString('utf8');

  const isDocx = mimeType.includes('wordprocessingml');
  const isXlsx = mimeType.includes('spreadsheetml');
  if (isDocx || isXlsx) {
    const { unzipSync, strFromU8 } = await import('fflate');
    const unzipped = unzipSync(new Uint8Array(buffer));
    const names = isDocx ? ['word/document.xml'] : ['xl/sharedStrings.xml', 'xl/worksheets/sheet1.xml'];
    const parts: string[] = [];
    for (const name of names) {
      const data = unzipped[name];
      if (!data) continue;
      let xml = strFromU8(data);
      xml = xml
        .replace(/<w:p[^>]*>/g, '\n') // paragraph breaks
        .replace(/<w:tab[^>]*\/>/g, '\t')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&#39;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n)))
        .replace(/&amp;/g, '&');
      parts.push(xml);
    }
    return parts.join('\n');
  }
  return '';
}

