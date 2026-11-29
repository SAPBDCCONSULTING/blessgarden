import { z } from 'zod';

/**
 * Cursor pagination (BRD section 22): all lists use cursors, never offsets.
 * The cursor encodes {t: createdAt ISO, id} and orders by createdAt DESC, id DESC.
 */

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 50;

const CursorJson = z.object({ t: z.string(), id: z.string() });

export function encodeCursor(at: { createdAt: Date | string; id: string }): string {
  const payload = {
    t: (typeof at.createdAt === 'string' ? new Date(at.createdAt) : at.createdAt).toISOString(),
    id: at.id,
  };
  return Buffer.from(JSON.stringify(payload)).toString('base64url');
}

export function decodeCursor(cursor?: string): { t: Date; id: string } | null {
  if (!cursor) return null;
  try {
    const json = CursorJson.parse(JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')));
    return { t: new Date(json.t), id: json.id };
  } catch {
    return null;
  }
}

export interface PageOptions {
  before?: string;
  after?: string;
  take?: number;
}

export interface PageResult<T> {
  items: T[];
  nextCursor?: string;
  prevCursor?: string;
}

export function pageTake(opts?: PageOptions): number {
  const raw = Number(opts?.take ?? DEFAULT_PAGE_SIZE);
  if (!Number.isFinite(raw) || raw <= 0) return DEFAULT_PAGE_SIZE;
  return Math.min(Math.floor(raw), MAX_PAGE_SIZE);
}

/**
 * Builds a Prisma `where` for cursor-based scrolling on {createdAt, id} DESC.
 * `after` = continue with items older than the cursor. Callers provide their
 * model-specific where-input type.
 */
export function cursorWhere<W>(opts?: PageOptions): W {
  const c = decodeCursor(opts?.after);
  if (!c) return {} as W;
  return {
    OR: [{ createdAt: { lt: c.t } }, { createdAt: c.t, id: { lt: c.id } }],
  } as W;
}

/** Extracts the continuation cursor from the last item of a page. */
export function nextCursorOf<T extends { id: string; createdAt: Date }>(items: T[]): string | undefined {
  if (items.length === 0) return undefined;
  const last = items[items.length - 1];
  return encodeCursor({ createdAt: last.createdAt, id: last.id });
}
