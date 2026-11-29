import { addDays, addHours, addWeeks } from '../src/common/utils/date';

/**
 * Seed utilities: relative dates (BRD 24.1 "dates are relative so the demo
 * always looks current"), a deterministic PRNG for generating the ~120
 * residents, and a tiny PDF builder for demo documents.
 */

export function rel(spec?: string | null, base = new Date()): Date | null {
  if (!spec) return null;
  const s = spec.trim().toLowerCase();
  if (s === '' || s === 'now') return new Date(base);
  const m = /^([+-]?)\s*(\d+)\s*(m|h|d|w)$/.exec(s);
  if (!m) return null;
  const sign = m[1] === '-' ? -1 : 1;
  const n = Number(m[2]) * sign;
  switch (m[3]) {
    case 'm': return new Date(base.getTime() + n * 60_000);
    case 'h': return addHours(base, n);
    case 'd': return addDays(base, n);
    case 'w': return addWeeks(base, n);
    default: return null;
  }
}

/** Deterministic PRNG (mulberry32) — same seed → same demo every time. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const pick = <T>(rand: () => number, arr: T[]): T => arr[Math.floor(rand() * arr.length)];

/**
 * Minimal one-page PDF with correct xref offsets, used for the seeded demo
 * documents (community guidelines, minutes, financial statement).
 */
export function makeSimplePdf(title: string, paragraphs: string[]): Buffer {
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  let content = `BT /F1 18 Tf 72 780 Td (${esc(title)}) Tj ET\n`;
  content += `BT /F1 11 Tf 72 752 Td 0 -20 Td\n`;
  for (const p of paragraphs) {
    content += `(${esc(p)}) Tj 0 -16 Td\n`;
  }
  content += `ET\n`;

  const objects: string[] = [];
  objects.push('<< /Type /Catalog /Pages 2 0 R >>');
  objects.push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>`);
  const stream = `BT /F1 11 Tf 72 780 Td (${esc(title)}) Tj ET\n` +
    paragraphs.map((p) => `(${esc(p)}) Tj 0 -16 Td`).join('\n') + ' ET';
  objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    pdf += `${String(off).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}