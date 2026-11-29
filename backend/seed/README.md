# Demo database seed

The seed data is versioned under `backend/seed/data/`. Reference data is safe for every environment; the Gurugram demo community is for local development and demonstrations only.

## Fresh Docker database

The three-service Compose stack sets `SEED_PROFILE=demo`. When the backend starts it applies Prisma migrations, loads reference data, loads demo households/users/content using stable `seedKey` values, then starts the API. This is safe to repeat and does not wipe existing application records. Keep `NODE_ENV` out of production demo mode; startup validation refuses demo seeding in production.

Start the stack with `docker compose up --build`; the app is at `http://localhost:8080`. Fixed development OTP is `123456`; the login screen also offers seeded demo personas when `DEV_QUICK_LOGIN=true`.

## Seed an existing local PostgreSQL database

From the repository root, run `npm run seed:demo -w backend` after setting the backend environment (`DATABASE_URL`, `SESSION_SECRET`, `APP_URL`, `API_URL`, `CORS_ORIGIN`, and `SEED_PROFILE=demo`). The command runs reference and demo loaders idempotently. `npm run seed:verify -w backend` checks baseline reference data. Do **not** use `seed:reset` on a database with data you need: reset truncates application tables.

## Content coverage

`data/demo/gurugram-block/community-content.json` seeds example community posts/comments/polls, complaint statuses, upcoming/past activities and volunteer slots, marketplace listings, and a moderation report. Each row has a stable key so repeated seeds do not create duplicates. Replace this fictional fixture when preparing another community; never put real resident data in demo fixtures.
