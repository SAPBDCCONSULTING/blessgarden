import fs from 'fs';
import path from 'path';

/**
 * Prompt templates are versioned text files in backend/prompts/ (BRD 14.9),
 * never strings scattered through code. {{placeholders}} are substituted at
 * call time. Files are cached in memory.
 */
const cache = new Map<string, string>();

function resolvePromptsDir(): string {
  const candidates = [
    path.resolve(__dirname, '../../../prompts'), // from dist/modules/ai
    path.resolve(__dirname, '../../prompts'), // from src/modules/ai
    path.resolve(process.cwd(), 'prompts'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir)) return dir;
  }
  return candidates[0];
}

export function loadPrompt(name: string, vars: Record<string, string> = {}): string {
  const key = name;
  let template = cache.get(key);
  if (!template) {
    try {
      template = fs.readFileSync(path.join(resolvePromptsDir(), `${key}.md`), 'utf8');
      cache.set(key, template);
    } catch {
      template = `You are the BlockCircle assistant task "${name}". Use only the provided context. Be concise.`;
    }
  }
  return template.replace(/\{\{(\w+)\}\}/g, (_, v: string) => vars[v] ?? '');
}

/** All feature keys of the AI capability matrix (BRD 14.7). */
export const AI_FEATURES = [
  'complaint_classify',
  'complaint_duplicates',
  'complaint_photo',
  'complaint_priority',
  'complaint_summary',
  'recurring_issues',
  'announcement_draft',
  'translation',
  'assistant_qa',
  'thread_summary',
  'content_flagging',
  'listing_assist',
  'activity_assist',
  'minutes_draft',
  'digest',
  'insights',
  'semantic_search',
  'tone_nudge',
] as const;

export type AiFeatureKey = (typeof AI_FEATURES)[number];
