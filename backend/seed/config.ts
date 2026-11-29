import path from 'path';
import fs from 'fs';
import { env } from '../src/config/env';

/**
 * Seed configuration (BRD 24). The profile is chosen with SEED_PROFILE
 * (none | reference | demo). Demo data is development/demo only.
 */
export const DATA_ROOT = path.resolve(__dirname, 'data');
export const DEMO_DIR = path.join(DATA_ROOT, 'demo', 'gurugram-block');

export type SeedProfile = 'none' | 'reference' | 'demo';

export function getProfile(): SeedProfile {
  return env().SEED_PROFILE as SeedProfile;
}

export function refuseDemoInProduction(): void {
  if (env().NODE_ENV === 'production' && getProfile() === 'demo') {
    console.error('Demo seed data must never be loaded in production (BRD 24.1).');
    process.exit(1);
  }
}

export function readJson<T>(file: string): T {
  const raw = fs.readFileSync(file, 'utf8');
  return JSON.parse(raw) as T;
}

export function readReference<T>(name: string): T {
  return readJson<T>(path.join(DATA_ROOT, 'reference', `${name}.json`));
}

export function readDemo<T>(name: string): T {
  return readJson<T>(path.join(DEMO_DIR, `${name}.json`));
}