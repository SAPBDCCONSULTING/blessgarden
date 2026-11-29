/**
 * Text utilities: PII redaction for AI prompts (BRD 14.9), text chunking
 * for embeddings, and language helpers for English/Hindi/Hinglish.
 */

/** Strips phone numbers and emails from free text before it goes to the AI provider. */
export function redactPII(text: string): string {
  return text
    // email addresses
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/gi, '[contact redacted]')
    // long digit runs with separators (phones in any common format)
    .replace(/(?:\+?\d[\d\s().-]{7,}\d)/g, (m) => {
      // Avoid destroying numbers embedded in ids/times: only redact when it
      // looks like a phone (>=10 digits after removing non-digits).
      const digits = m.replace(/\D/g, '');
      return digits.length >= 10 ? '[contact redacted]' : m;
    });
}

/** Detects Devanagari script (used to route Hindi content). */
export function hasDevanagari(text: string): boolean {
  return /[\u0900-\u097F]/.test(text);
}

export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return text.slice(0, max - 1).trimEnd() + '…';
}

/** Safe display name for a file, returning a normalized generic name when dodgy. */
export function safeFileName(name?: string | null): string {
  if (!name) return 'file';
  const cleaned = name.replace(/[/\\]/g, '_').replace(/[\u0000-\u001f]/g, '');
  return truncate(cleaned, 120) || 'file';
}

/**
 * Splits extracted text into overlapping chunks for embedding.
 * Paragraph-aware to keep semantic units together.
 */
export function chunkText(text: string, maxChars = 1400, overlapChars = 150): string[] {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!normalized) return [];
  if (normalized.length <= maxChars) return [normalized];

  const paragraphs = normalized.split(/\n{2,}/);
  const chunks: string[] = [];
  let current = '';

  const push = () => {
    if (current.trim().length > 0) chunks.push(current.trim());
    current = current.length > overlapChars ? current.slice(-overlapChars) : current;
  };

  for (const para of paragraphs) {
    if (para.length > maxChars) {
      // Split long paragraphs by sentences, then hard-wrap if needed.
      const sentences = para.split(/(?<=[.!?।])\s+/);
      for (const s of sentences) {
        if (current.length + s.length > maxChars) push();
        if (s.length > maxChars) {
          for (let i = 0; i < s.length; i += maxChars - overlapChars) {
            chunks.push(s.slice(i, i + maxChars).trim());
          }
          current = '';
        } else {
          current += (current ? ' ' : '') + s;
        }
      }
    } else if (current.length + para.length > maxChars) {
      push();
      current += para;
    } else {
      current += (current ? '\n\n' : '') + para;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

export function titleCase(text: string): string {
  return text
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');
}

export function searchable(value?: string | null): string {
  return (value ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Small-group privacy (BRD 14.6): hides counts below the configured minimum. */
export function suppressSmallCount(
  count: number,
  minCount: number,
): number | null {
  if (count < minCount) return null;
  return count;
}
