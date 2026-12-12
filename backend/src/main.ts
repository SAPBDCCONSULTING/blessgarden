import 'reflect-metadata';
import path from 'path';
import { spawnSync } from 'child_process';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { PrismaClient } from '@prisma/client';

import { loadEnvFiles, env, validateEnv, isProduction } from './config/env';
import { logger, setLogThreshold } from './common/logger';
import { configuredOrigins, isAllowedOrigin } from './common/allowed-origins';
import { AppModule } from './app.module';

/**
 * Backend startup sequence (BRD section 20.3):
 *   1. validate environment variables, failing with a clear message
 *   2. run database migrations (prisma migrate deploy, incl. extensions)
 *   3. load the configured seed profile idempotently (reference or demo)
 *   4. create the bootstrap Super Admin if none exists
 *   5. start the job runner (pg-boss, inside the backend process)
 *   6. start the HTTP server
 */

const repoBase = path.resolve(__dirname, '..'); // backend/ whether running from src or dist

function runCommand(cmd: string, args: string[], label: string): boolean {
  const result = spawnSync(cmd, args, {
    cwd: repoBase,
    stdio: 'inherit',
    env: process.env,
  });
  if (result.status !== 0) {
    logger.error('startup', {
      step: label,
      note: 'command failed — see output above',
      status: result.status ?? 'killed',
    });
    return false;
  }
  return true;
}

function runMigrations(): boolean {
  const prismaCli = require.resolve('prisma/build/index.js');
  const schema = path.join(repoBase, 'prisma', 'schema.prisma');
  logger.info('startup', { step: 'migrations' });
  return runCommand(process.execPath, [prismaCli, 'migrate', 'deploy', '--schema', schema], 'migrate deploy');
}

function runReferenceSeed(): boolean {
  if (env().SEED_PROFILE === 'none') return true;
  const command = env().SEED_PROFILE === 'demo' ? 'demo' : 'reference';
  logger.info('startup', { step: `${command} seed`, profile: env().SEED_PROFILE });
  return runCommand(
    process.execPath,
    ['--import', 'tsx', path.join(repoBase, 'seed', 'cli.ts'), command],
    `seed:${command}`,
  );
}

async function ensureBootstrapSuperAdmin(): Promise<void> {
  const phone = env().BOOTSTRAP_SUPERADMIN_PHONE;
  if (!phone) {
    logger.warn('startup', { step: 'bootstrap super admin', note: 'no bootstrap phone configured' });
    return;
  }
  const prisma = new PrismaClient();
  try {
    const existingSuper = await prisma.user.count({
      where: { roles: { some: { key: 'super_admin' } } },
    });
    if (existingSuper > 0) {
      logger.info('startup', { step: 'bootstrap super admin', note: 'exists' });
      return;
    }
    const existing = await prisma.user.findUnique({ where: { phone } });
    if (existing) {
      logger.warn('startup', {
        step: 'bootstrap super admin',
        note: 'phone already used by a non-super-admin account; not touching it',
      });
      return;
    }
    await prisma.user.create({
      data: {
        fullName: env().BOOTSTRAP_SUPERADMIN_NAME,
        phone,
        status: 'ACTIVE',
        profile: { create: {} },
        roles: { connect: { key: 'super_admin' } },
      },
    });
    logger.info('startup', { step: 'bootstrap super admin', note: 'created' });
  } finally {
    await prisma.$disconnect();
  }
}

async function bootstrap() {
  loadEnvFiles();
  validateEnv();
  setLogThreshold(env().LOG_LEVEL);
  logger.info('startup', { step: 'environment', nodeEnv: env().NODE_ENV });

  if (!runMigrations()) process.exit(1);
  if (!runReferenceSeed()) process.exit(1);
  await ensureBootstrapSuperAdmin();

  process.on('uncaughtException', (err) => {
    console.error('[uncaughtException]', err);
    process.exit(1);
  });
  process.on('unhandledRejection', (reason) => {
    console.error('[unhandledRejection]', reason);
    process.exit(1);
  });

  logger.info('startup', { step: 'creating-nest-app' });
  let app;
  try {
    app = await NestFactory.create(AppModule);
  } catch (err) {
    console.error('[CREATE ERROR]', err);
    process.exit(1);
  }
  logger.info('startup', { step: 'nest-app-created' });
  app.setGlobalPrefix('api/v1', { exclude: ['health/(.*)'] });
  app.use(helmet());
  const allowedOrigins = new Set(
    configuredOrigins(env().CORS_ORIGIN, env().APP_URL, env().API_URL),
  );
  app.enableCors({
    origin: (requestOrigin, callback) => {
      if (isAllowedOrigin(requestOrigin, allowedOrigins)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: false,
      validationError: { target: false, value: false },
    }),
  );

  app.enableShutdownHooks();
  const port = env().PORT;
  await app.listen(port, '0.0.0.0');
  logger.info('startup', { step: 'http server', port, apiPrefix: '/api/v1' });

  // OpenAPI documentation is generated automatically and is not exposed
  // publicly in production (BRD 22).
  if (!isProduction()) {
    const config = new DocumentBuilder()
      .setTitle('BlockCircle API')
      .setDescription('BlockCircle — AI-Powered Residential Community Platform')
      .setVersion('1.0')
      .addCookieAuth('bc_session')
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('api/v1/docs', app, document);
    logger.info('startup', { step: 'openapi', path: '/api/v1/docs' });
  }
}

bootstrap().catch((err) => {
  logger.error('startup.fatal', { err: String(err?.message ?? err) });
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
