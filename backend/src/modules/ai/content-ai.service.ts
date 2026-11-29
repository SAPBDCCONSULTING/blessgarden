import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { truncate } from '../../common/utils/text';
import { AiManager } from './ai.manager';
import { loadPrompt } from './prompts';

/** Output schemas for content + workflow assistance (BRD 14.4). */
export const AnnouncementDraftSchema = z.object({
  title: z.string(),
  body: z.string(),
  categoryKey: z.string().nullable(),
});
export const TranslationSchema = z.object({ translation: z.string() });
export const ListingAssistSchema = z.object({
  title: z.string(),
  categoryKey: z.string().nullable(),
  description: z.string(),
});
export const ActivityDraftSchema = z.object({ description: z.string(), announcement: z.string().optional() });
export const MinutesSchema = z.object({
  minutes: z.string(),
  decisions: z.array(z.string()).default([]),
  actionItems: z.array(z.string()).default([]),
});
export const FlagSchema = z.object({
  flags: z.array(z.enum(['spam', 'abusive', 'personal_info', 'misleading'])).default([]),
  confidence: z.number().min(0).max(1).default(0),
});
export const ToneSchema = z.object({ calmVersion: z.string() });

/**
 * Content and workflow assistance (BRD 14.4). Every result is a SUGGESTION
 * a human reviews; failures return null so callers keep the plain editor.
 */
@Injectable()
export class ContentAiService {
  constructor(private ai: AiManager) {}

  /** announcement_draft — rough notes to structured notice (admin approves). */
  draftAnnouncement(userId: string, notes: string, categories: { key: string; nameEn: string }[], language: 'EN' | 'HI') {
    const guess = announcementKeywordCategory(notes, categories);
    const langNote = language === 'HI' ? 'Reply in Hindi (Devanagari script).' : 'Reply in clear, simple English.';
    return this.ai.run('announcement_draft', userId, {
      system: loadPrompt('announcement-draft.v1', { language: langNote }),
      prompt: `Categories: ${categories.map((c) => c.key).join(', ')}\nRough notes from the committee:\n${truncate(notes, 1200)}`,
      schema: AnnouncementDraftSchema,
      maxTokens: 700,
      mock: {
        text: 'mock',
        value: { title: guess ? `${guess} notice` : 'Community notice', body: notes.trim(), categoryKey: null },
      },
    });
  }

  /** translation — announcements and posts between English and Hindi. */
  translate(userId: string, text: string, target: 'EN' | 'HI') {
    return this.ai.run('translation', userId, {
      system: loadPrompt('translation.v1', {
        target: target === 'HI' ? 'Hindi in Devanagari script' : 'simple English',
      }),
      prompt: text,
      schema: TranslationSchema,
      maxTokens: 1200,
      mock: { text: JSON.stringify({ translation: text }), value: { translation: text } },
    });
  }

  /** listing_assist — category, title and description suggestion. */
  assistListing(userId: string, notes: string, types: string[]) {
    return this.ai.run('listing_assist', userId, {
      system: loadPrompt('listing-assist.v1'),
      prompt: `Types: ${types.join(', ')}\nRough notes: ${truncate(notes, 600)}`,
      schema: ListingAssistSchema,
      maxTokens: 400,
      mock: {
        text: 'mock',
        value: { title: truncate(notes, 60), categoryKey: null, description: notes.trim() },
      },
    });
  }

  /** activity_assist — description and announcement draft; admin approves. */
  draftActivity(userId: string, title: string, notes: string) {
    return this.ai.run('activity_assist', userId, {
      system: loadPrompt('activity-assist.v1'),
      prompt: `Activity title: ${title}\nNotes: ${truncate(notes, 800)}`,
      schema: ActivityDraftSchema,
      maxTokens: 500,
      mock: { text: 'mock', value: { description: notes.trim() } },
    });
  }

  /** minutes_draft — draft minutes; the admin edits and approves. */
  draftMinutes(userId: string, notes: string) {
    return this.ai.run('minutes_draft', userId, {
      system: loadPrompt('minutes-draft.v1'),
      prompt: truncate(notes, 4000),
      schema: MinutesSchema,
      maxTokens: 1200,
      mock: { text: 'mock', value: { minutes: notes.trim(), decisions: [], actionItems: [] } },
    });
  }

  /** content_flagging — flags land in the moderation queue; a human decides. */
  flagContent(userId: string | null, text: string) {
    return this.ai.run('content_flagging', userId, {
      system: loadPrompt('content-flagging.v1'),
      prompt: truncate(text, 1000),
      schema: FlagSchema,
      maxTokens: 150,
      mock: {
        text: 'mock',
        value: {
          flags: /http|bit\.ly|buy now|earn money|click here|whatsapp me/i.test(text) ? ['spam'] : [],
          confidence: 0.6,
        },
      },
    });
  }

  /** tone_nudge — optional calmer rewrite shown before submitting. */
  toneNudge(userId: string, text: string) {
    const calm = text
      .replace(/!{2,}/g, '!')
      .replace(/\b(angry|idiot|stupid|worst)\b/gi, (m) => (/angry/i.test(m) ? 'upset' : 'unhelpful'));
    return this.ai.run('tone_nudge', userId, {
      system: loadPrompt('tone-nudge.v1'),
      prompt: text,
      schema: ToneSchema,
      maxTokens: 400,
      mock: { text: 'mock', value: { calmVersion: calm } },
    });
  }
}

function announcementKeywordCategory(text: string, categories: { key: string; nameEn: string }[]) {
  const low = text.toLowerCase();
  const rules: [string, string[]][] = [
    ['water-supply', ['water', 'supply', 'tank']],
    ['electricity', ['power', 'electric', 'dhbvn', 'outage']],
    ['maintenance', ['maintenance', 'repair', 'work']],
    ['safety', ['safety', 'alert', 'caution', 'fire']],
    ['community-meeting', ['meeting', 'agm', 'gathering']],
    ['events-celebrations', ['holi', 'diwali', 'lohri', 'celebrat', 'festival', 'event']],
    ['park-common-areas', ['park', 'common']],
  ];
  for (const [key, needles] of rules) {
    if (needles.some((n) => low.includes(n))) {
      const found = categories.find((c) => c.key === key);
      if (found) return found.nameEn;
    }
  }
  return null;
}

