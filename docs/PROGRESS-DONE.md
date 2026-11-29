# BlockCircle — Build Progress (DONE)

Last updated 2026-11-29. Verified checkpoints only; remaining acceptance work is tracked in `PROGRESS-TODO.md`.

## ✅ Infrastructure & environment
- [x] Root scaffolding: `package.json` (npm workspaces), `docker-compose.yml` (exactly 3 services: db/backend/frontend), `.env.example` (Appendix A), `.gitignore`
- [x] Backend project config: `package.json`, `tsconfig.json`, `tsconfig.build.json`, `nest-cli.json`, `Dockerfile`, `.dockerignore`
- [x] Frontend project config: Next.js 14 App Router `package.json`, `tsconfig.json`, `next.config.mjs`, Tailwind design tokens, PostCSS, Dockerfile, nginx config, `.dockerignore`, Playwright config
- [x] `npm install` succeeds (1017 packages), Prisma client generated
- [x] PostgreSQL 16 running via Docker (`pgvector/pgvector:pg16`) on host port **5434** (5432/5433 were taken by other local projects)
- [x] `CREATE EXTENSION vector` + `pg_trgm` enabled
- [x] Prisma **migration generated + applied** — 75 tables + HNSW (`DocumentChunk_embedding_idx`, `PostChunk_embedding_idx`) + 10 trigram GIN indexes

## ✅ Prisma data model (BRD §21 — complete)
- [x] Enums + identity (User, OtpChallenge, Session, ConsentRecord, ResidentProfile, Role, Permission, RolePermission, UserRestriction)
- [x] Household & registration (Household, HouseholdMember, HouseholdMembershipHistory, RegistrationRequest, ApprovalHistory, InviteCode, ResidentListEntry, DataDeletionRequest)
- [x] Community (PostCategory, CommunityPost, Comment, Reaction, Bookmark, Poll, PollOption, PollParticipation, PollVote, ContentReport, ModerationAction)
- [x] Announcements (AnnouncementCategory, Announcement, AnnouncementVersion, AnnouncementAudience, AnnouncementRead, AnnouncementAcknowledgement)
- [x] Complaints (ComplaintCategory, ComplaintLocation, Complaint, ComplaintUpdate, ComplaintComment, ComplaintAssignment, ComplaintFollow, ComplaintLink)
- [x] Activities (ActivityCategory, Activity, ActivityRegistration, ActivitySuggestion, VolunteerSlot, ActivityVolunteer, ParkSlotRequest)
- [x] Board (ListingCategory, MarketplaceListing, ListingResponse, ListingSave)
- [x] Directory (UsefulContact, EmergencyNumber, EmergencyContact)
- [x] Documents/Files (DocumentCategory, Document, DocumentVersion, DocumentChunk, PostChunk, FileObject, FileBlob)
- [x] Notifications (NotificationTypeRef, Notification, NotificationPreference, PushSubscription, DigestRun)
- [x] AI (AIFeatureSetting, AIInteraction, AIUsage) + System (CommunitySettings, AuditLog)

## ✅ Backend core
- [x] `config/env.ts` — zod env validation, fails fast; production guards (OTP provider, demo seed)
- [x] `common/logger.ts` — structured JSON logging
- [x] Common utils: `id`, `phone` (E.164), `date` (IST), `text` (redact/chunk/suppress), `pagination` (cursor)
- [x] `RateLimitService` (in-memory sliding window with `check`/`peek`/`reset`)
- [x] `SessionLoader` + `hashSessionToken` (HMAC keyed), `user-context.ts`
- [x] `http-errors.ts` (ApiException), `audit-helpers.ts` (audit + assertRecentVerification)
- [x] `security/cookies.ts` (signed phone token, session cookie helpers)
- [x] `security/guards.ts` — SessionAuthGuard + PermissionsGuard; decorators (`Public`, `RequirePermissions`, `RequireAnyPermission`, `CurrentUser`)
- [x] `interceptors/transform.interceptor.ts` ({data} envelope), `filters/http-error.filter.ts` (consistent errors)
- [x] `middleware/request-id` + `middleware/origin-check` (CSRF)
- [x] `database/prisma.module.ts` (global PrismaService)
- [x] `main.ts` (startup: validate env → migrate deploy → reference seed → bootstrap Super Admin → HTTP) + `app.module.ts` (all module wiring + guards/filter/interceptor)

## ✅ Integrations
- [x] SMS: `otp-providers.ts` (console/fixed/sms + SmsSender), `sms.module.ts` (global)
- [x] Email: `email-providers.ts` (console/smtp), `email.module.ts` (global)
- [x] AI provider: `ai-provider.interface.ts`, `openai.provider.ts` (OpenAI-compatible), `mock.provider.ts` (deterministic), `ai-provider.module.ts`
- [x] Push: `push.service.ts` (VAPID, auto-gen in dev), `push.module.ts` (global)

## ✅ Jobs infra
- [x] `jobs.service.ts` (pg-boss lifecycle, register/send/schedule, `Jobs` constants) + `jobs.module.ts`

## ✅ Feature modules (backend)
- [x] **settings** — service/controller/module (singleton + editable categories/locations)
- [x] **roles** — service/controller/module (role assignment, permission remap, super-admin health)
- [x] **auth** — service/controller/module (OTP request/verify, sessions, re-verify, dev quick login, logout-all)
- [x] **users** — service/controllers/module (profile, privacy, photo, deactivate/reactivate, restrict, DPDP data requests)
- [x] **files** — file-storage (abstract + Prisma), files.service, file-access.service, controller, module (StorageService interface)
- [x] **notifications** — service (dedup, quiet hours, channel prefs), digest.service, controller, module (+ push deliver + digest registrar)
- [x] **health** + root controller
- [x] **audit** — module + controller (read-only audit log)
- [x] **households** — service/controller/module
- [x] **registrations** — service/controller/module (submit/approve/reject/request-info/import/invite codes)
- [x] **community** — posts.service, comments.service, polls.service, community.controller, module
- [x] **ai** — ai.manager, embeddings.service (pdf/docx extract + vector), assistant.service (RAG), complaint-ai.service, content-ai.service, ai.controller, ai-admin.controller, ai-insights.controller, prompts loader, module
- [x] **announcements** — service (listFor/getFor/read/ack/admin CRUD/stats/publishDue/expireDue + audience fan-out notifications on publish & scheduled), resident controller, admin controller, module + jobs registrar (`publish-due`, `expire`)
- [x] **complaints** — state machine (`complaint-states`), resident service/controller, admin service/controller (assign/internal notes/priority/link duplicates/conflict-of-interest), module + SLA sweep job
- [x] **activities** — service/controllers/module (RSVP, volunteering, suggestions, park slot requests + overlap warning) + RSVP reminder job
- [x] **board** — service/controllers/module (listings, contact sharing, report/moderation) + expiry job
- [x] **directory** — service/controller (privacy-aware residents + contacts + emergency numbers)
- [x] **documents** — service/controller/module (versions, visibility, authenticated download) + embed job
- [x] **moderation** — service/controller/module (queue + hide/remove/restore/lock/dismiss)
- [x] **search** — service/controller/module (permission-filtered keyword search)
- [x] **admin** — dashboard aggregates service/controller/module
- [x] **jobs cleanup** — daily maintenance service (OTP/session/orphans/AI debug/anonymisation)

## Jobs
- [x] `Jobs` constants updated: `PUBLISH_ANNOUNCEMENTS`, `EXPIRE_ANNOUNCEMENTS`, `EXPIRE_LISTINGS`, `RSVP_REMINDERS`, `COMPLAINT_SLA_SWEEP`, `CLEANUP`, `DIGEST_WEEKLY`, `EMBED_DOCUMENT`, `EMBED_POST`, `NOTIFY_PUSH`
- [x] Cron schedules registered (announcement publish/expire, listing expire, RSVP, complaint SLA, cleanup, digest)

## ✅ AI prompts (versioned `.md` templates, §14.9)
- [x] assistant-system, assistant-answer, complaint-classify/duplicates/photo/priority/summary, announcement-draft, translation, digest, content-flagging, listing-assist, activity-assist, minutes-draft, tone-nudge

## ✅ Reference seed data (JSON, §24.2)
- [x] roles, permissions, role-permissions, 7 category catalog files, notification-types, ai-features, emergency-numbers, community-settings

## ✅ Backend build
- [x] `npm run build -w backend` passes (exit 0)
- [x] `npm run build -w frontend` and `npm run typecheck -w frontend` pass (2026-11-29)
- [x] Fixed Next.js PostCSS export, missing shared UI components, and OTP verification types
- [x] Added OTP registration with required consent, pre-auth English/Hindi picker, and tests for login/registration/route guard
- [x] Implemented resident/admin module pages and backend-connected forms/actions for the available API workflows
- [x] Added manifest, offline fallback, service worker, Web Push subscription UI, and SVG app mark
- [x] Replaced the stale Vite/nginx container with a Next.js standalone Node runtime and backend rewrites
- [x] Verified `npm run build -w frontend`, `npm run typecheck -w frontend`, `npm test -w frontend`, `npm run build -w backend`, `docker compose config`, `docker compose build frontend`, and four Playwright smoke tests against both dev and standalone-container servers
- [x] Added stable-key demo content for posts/comments/polls, complaint statuses, activities/volunteers, listings and moderation reports; demo profile now loads the full data at backend startup
- [x] Repeated `seed:demo` twice; verified stable record counts (8 posts, 6 complaints, 5 activities, 5 listings) with no duplicates
- [x] Verified 8 Playwright E2E cases against the live PostgreSQL-backed API, including resident RSVP/reaction/listing-save reversal and admin workspaces

- [x] Seed TS code: `config.ts`, `util.ts`, `schemas.ts`, `loaders/reference.ts`, `loaders/demo.ts`, `loaders/demo-content.ts`, `index.ts`, `cli.ts`
- [x] Demo gurugram-block data: community, households (C-1..C-76 generated), users (13 personas + generated residents), name-pools, announcements (scheduled/critical/targeted/archived), documents (EN/HI/committee-only + generated PDFs), useful-contacts
- [x] `seed/cli.ts reference` + `demo` + verify run against live DB
- [x] **Boot verified end-to-end**: migrations → reference seed → bootstrap Super Admin → Nest app → pg-boss (9 queues) → HTTP; `/health/ready`, `/api/v1/settings`, categories, quick-login, OTP session, permission enforcement (403 for residents on admin), dashboard aggregates all working

## 🧭 Not yet done (see PROGRESS-TODO.md)
AI evaluation fixtures + backend unit/API tests + raster PWA install icons + root deployment README + full route-by-route iOS/Android accessibility review.