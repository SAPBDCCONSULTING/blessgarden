import { PrismaClient } from '@prisma/client';
import { loadEnvFiles, validateEnv } from '../src/config/env';
import { refuseDemoInProduction } from './config';
import { runReferenceSeed, runDemoSeed, resetDemoSeed, verifySeed } from './index';

/**
 * Seed CLI (BRD 24.3):
 *   seed:reference  — load reference data (also runs on backend startup)
 *   seed:demo       — load reference + demo data (development/demo only)
 *   seed:reset      — wipe and reload demo data (development only)
 *   seed:verify     — check required data exists
 *   seed:embed      — embeddings for demo docs/posts (requires an AI key)
 */
async function main() {
  loadEnvFiles();
  validateEnv();
  const cmd = process.argv[2] ?? 'reference';
  const prisma = new PrismaClient();
  try {
    switch (cmd) {
      case 'reference':
        await runReferenceSeed(prisma);
        break;
      case 'demo':
        refuseDemoInProduction();
        await runReferenceSeed(prisma);
        await runDemoSeed(prisma);
        break;
      case 'reset':
        refuseDemoInProduction();
        await resetDemoSeed(prisma);
        break;
      case 'verify':
        await verifySeed(prisma);
        break;
      case 'embed':
        console.log('[seed:embed] skipped — configure an AI key and run ai:embed to index documents.');
        break;
      default:
        console.error(`Unknown seed command: "${cmd}" (expected reference|demo|reset|verify|embed)`);
        process.exit(1);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});