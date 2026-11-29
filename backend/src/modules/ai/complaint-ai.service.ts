import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../../database/prisma.module';
import { truncate } from '../../common/utils/text';
import { AiManager } from './ai.manager';
import { loadPrompt } from './prompts';

/** Output schemas for complaint intelligence (BRD 14.3). */
export const ClassifySchema = z.object({
  categoryKey: z.string().nullable(),
  title: z.string(),
  summary: z.string(),
});
export const PrioritySchema = z.object({
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']),
  urgentSafety: z.boolean(),
});
export const DuplicatesSchema = z.object({ duplicateIds: z.array(z.string()).default([]) });
export const ThreadSummarySchema = z.object({ summary: z.string() });

/**
 * Complaint intelligence (BRD 14.3): classification, structured titles, photo
 * description, duplicate detection, priority suggestion and thread
 * summaries. Methods return null when the feature is off/failed — callers
 * fall back — and AI never closes, assigns or accuses.
 */
@Injectable()
export class ComplaintAiService {
  constructor(
    private prisma: PrismaService,
    private ai: AiManager,
  ) {}

  /** complaint_classify — category, structured title, short summary. */
  classifyComplaint(userId: string | null, description: string, categories: { key: string; nameEn: string; nameHi: string }[]) {
    const guess = complaintKeywordCategory(description, categories);
    return this.ai.run('complaint_classify', userId, {
      system: loadPrompt('complaint-classify.v1'),
      prompt: `Categories (choose one key): ${categories.map((c) => `${c.key}=${c.nameEn}`).join(', ')}\n\nResident complaint:\n${truncate(description, 1500)}`,
      schema: ClassifySchema,
      maxTokens: 300,
      mock: {
        text: 'mock',
        value: {
          categoryKey: guess?.key ?? null,
          title: guess ? `${guess.nameEn} issue reported` : 'Community issue reported',
          summary: truncate(description, 160),
        },
      },
    });
  }

  /** complaint_duplicates — similar open issues for linking; never discards. */
  async findComplaintDuplicates(userId: string | null, complaintId: string) {
    const complaint = await this.prisma.complaint.findUnique({
      where: { id: complaintId },
      include: { category: true, location: true },
    });
    if (!complaint) return null;
    const candidates = await this.prisma.complaint.findMany({
      where: {
        id: { not: complaint.id },
        status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'AWAITING_INFORMATION', 'ASSIGNED', 'IN_PROGRESS'] },
        OR: [{ categoryId: complaint.categoryId ?? undefined }, { locationId: complaint.locationId ?? undefined }],
      },
      take: 25,
      orderBy: { createdAt: 'desc' },
    });
    const words = new Set(
      `${complaint.title} ${complaint.description}`.toLowerCase().split(/\W+/).filter((w) => w.length > 3),
    );
    const heuristic = candidates
      .map((c) => {
        const text = `${c.title} ${c.description}`.toLowerCase();
        let hits = 0;
        for (const w of words) if (text.includes(w)) hits += 1;
        return { id: c.id, title: c.title, hits };
      })
      .filter((c) => c.hits >= 2)
      .map((c) => c.id)
      .slice(0, 3);

    const run = await this.ai.run('complaint_duplicates', userId, {
      system: loadPrompt('complaint-duplicates.v1'),
      prompt:
        `Current complaint:\ntitle: ${complaint.title}\ndescription: ${truncate(complaint.description, 800)}\n` +
        `category: ${complaint.category?.nameEn ?? 'unknown'}\nlocation: ${complaint.location?.nameEn ?? 'unspecified'}\n\n` +
        `Candidate issues (id | title | description):\n${candidates.map((c) => `${c.id} | ${c.title} | ${truncate(c.description, 200)}`).join('\n')}`,
      schema: DuplicatesSchema,
      maxTokens: 250,
      mock: { text: 'mock', value: { duplicateIds: heuristic } },
    });
    const valid = new Set(candidates.map((c) => c.id));
    const ids = (run?.value?.duplicateIds ?? heuristic).filter((id) => valid.has(id));
    return candidates.filter((c) => ids.includes(c.id)).map((c) => ({ id: c.id, title: c.title, status: c.status }));
  }

  /** complaint_priority — suggested priority and urgent-safety flag; admin decides. */
  suggestPriority(userId: string | null, complaint: { title: string; description: string; urgency: string; category: string }) {
    const safety = /burn|fire|shock|electric|exposed wire|gas leak|collapse|smoke|short circuit|danger|injur/i
      .test(`${complaint.title} ${complaint.description}`);
    const base = complaint.urgency === 'HIGH' ? 'HIGH' : complaint.urgency === 'LOW' ? 'LOW' : 'MEDIUM';
    return this.ai.run('complaint_priority', userId, {
      system: loadPrompt('complaint-priority.v1'),
      prompt: `title: ${complaint.title}\ndescription: ${truncate(complaint.description, 800)}\ncategory: ${complaint.category}\nresident-marked urgency: ${complaint.urgency}`,
      schema: PrioritySchema,
      maxTokens: 120,
      mock: { text: 'mock', value: { priority: safety ? 'URGENT' : base, urgentSafety: safety } },
    });
  }

  /** complaint_photo — visible characteristics only, never a diagnosis. */
  describePhoto(userId: string | null, imageBase64: string, mime: string) {
    return this.ai.run('complaint_photo', userId, {
      system: loadPrompt('complaint-photo.v1'),
      prompt: 'Describe what is visible in this photo at a factual, useful level for a maintenance report. Do not state causes or safety judgements.',
      images: [{ dataUrl: `data:${mime};base64,${imageBase64}` }],
      maxTokens: 250,
      mock: { text: 'Photo attachment noted for the maintenance team.' },
    });
  }

  /** complaint_summary — long-thread summaries (read-only). */
  summarizeThread(userId: string | null, thread: { author: string; text: string; at: string }[]) {
    const fallback = thread.slice(0, 2).map((m) => truncate(m.text, 90)).join(' | ');
    return this.ai.run('complaint_summary', userId, {
      system: loadPrompt('complaint-summary.v1'),
      prompt: thread.map((m) => `${m.at} — ${m.author}: ${m.text}`).join('\n'),
      schema: ThreadSummarySchema,
      maxTokens: 250,
      mock: { text: JSON.stringify({ summary: fallback }), value: { summary: fallback } },
    });
  }
}

/** Hindi/Hinglish/English keyword heuristic used by the mock provider path. */
export function complaintKeywordCategory(text: string, categories: { key: string; nameEn: string }[]) {
  const words: Record<string, string[]> = {
    'water-supply-plumbing': ['water', 'tap', 'leak', 'pipeline', 'plumb', 'tank'],
    'electricity-lighting': ['light', 'electric', 'bulb', 'wire', 'shock', 'power'],
    'garbage-cleanliness': ['garbage', 'waste', 'trash', 'dustbin', 'clean'],
    'park-maintenance': ['park', 'swing', 'garden', 'grass', 'bench'],
    'road-common-areas': ['road', 'tile', 'wall', 'path', 'drain'],
    'noise-disturbances': ['noise', 'loud', 'music', 'disturb'],
    'security-concerns': ['theft', 'security', 'stranger', 'suspicious', 'gate'],
    'common-infrastructure': ['lift', 'pump', 'generator', 'intercom'],
  };
  if (/नल|पानी/.test(text)) return categories.find((c) => c.key === 'water-supply-plumbing') ?? null;
  if (/बत्ती|बिजली/.test(text)) return categories.find((c) => c.key === 'electricity-lighting') ?? null;
  if (/कचरा/.test(text)) return categories.find((c) => c.key === 'garbage-cleanliness') ?? null;
  const low = text.toLowerCase();
  for (const [key, needles] of Object.entries(words)) {
    if (needles.some((n) => low.includes(n))) {
      const cat = categories.find((c) => c.key === key);
      if (cat) return cat;
    }
  }
  return null;
}
