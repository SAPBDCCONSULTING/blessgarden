# BlockCircle — Remaining Work (TODO)

Inverse of `PROGRESS-DONE.md`. Checked = done.

## Backend modules
- [x] All feature modules (community, announcements, complaints, activities, board, directory, documents, moderation, search, admin, AI) — DONE
- [x] `npm run build -w backend` passes

## Seed system (BRD §24) — DONE
- [x] config/util/schemas/loaders/index/cli + reference + demo gurugram-block JSON
- [x] `seed:reference` + `seed:demo` + `seed:verify` verified; boot verified

## Remaining
- [ ] `seed/ai-eval/questions.json` (permission traps, Hindi/Hinglish, injection) + `scripts/ai-eval.ts`
- [ ] `scripts/gen-icons.ts` + PWA icons
- [ ] Tests (backend unit + supertest API; frontend smoke exists)
- [x] Frontend — **Next.js** feature workflows implemented (remaining platform/acceptance gaps below)
- [x] Added idempotent demo fixtures for community posts/comments/polls, complaints, activities/volunteer slots, listings and a moderation report; `SEED_PROFILE=demo` now loads these automatically on backend startup.
- [x] Documented fresh database and repeatable manual seed workflow in `backend/seed/README.md`.
- [ ] README.md + docs

## Tests
- [ ] `backend/test/setup.ts` + unit tests (permission matrix, complaint state machine, phone, date, small-count suppression)
- [ ] API test (supertest): OTP login + permission checks per persona + complaint transitions + poll dedupe
- [x] `frontend/e2e/smoke.spec.ts` — login + language, protected route, offline page, registration consent

## Frontend — **Next.js** (per user instruction; note: BRD §19.2 lists Vite+Spa — deviation documented)
- [x] Next.js 14 App Router, standalone output and Docker runtime. Auth redirects are enforced by the app shells; server middleware remains a hardening option.
- [x] Fixed PostCSS export, shared UI primitives, OTP response typing and first-time registration consent validation.
- [x] Styles: `globals.css` design tokens (BRD §18.2), Tailwind config
- [x] Shared UI primitives and responsive AppShell/AdminShell
- [x] API client, TanStack Query hooks, session context, i18n provider and English/Hindi dictionaries
- [x] OTP login/verify and development quick-login panel
- [x] Resident flows: OTP registration, home, community posts/comments/reactions/polls/reports, announcements/read/ack, complaint filing/evidence/follow-up, activities/RSVP/volunteer/suggestions/park requests, board listings/respond/save, directory/contacts, documents/download, notifications/preferences/push, assistant/search, profile/privacy/photo/sessions/data requests
- [x] Admin flows: dashboard, registration approvals/info requests, invite codes, residents/status/roles, household/member/lease/emergency-contact management, complaint workflow/assignment/internal notes/duplicates/AI priority, announcements/digest, moderation, activities/suggestions/park requests, listings, document uploads/archival, contacts/emergency numbers, AI controls/insights/reindex, settings/categories, role permissions, audit and data requests
- [x] PWA manifest, offline navigation fallback, service worker, Web Push subscription flow and SVG app mark; actual standalone Docker image build + browser tests pass
- [ ] Add raster 192px/512px install icons and verify installation/offline behavior on iOS/Android devices
- [x] Inter + Noto Sans Devanagari fonts, with pre-auth English/Hindi picker and persisted language preference

## Docs & final validation
- [ ] `README.md` (setup, seed commands, deployment, restore, restore-test)
- [ ] Boot verification: start backend against DB, confirm reference seed + bootstrap Super Admin work
- [x] Frontend strict type check + `next build` + Vitest pass
- [x] Playwright suite passes against the live API/database: login, auth redirect, demo persona, seeded Community/Activities/Complaints/Board, reversible RSVP/reaction/listing-save, admin workspaces, offline, registration
- [ ] Remaining route-by-route accessibility and real iOS/Android device acceptance
- [x] Next.js frontend Docker image builds and serves tested routes from standalone output
- [ ] Run backend unit tests

## Known items to double-check at boot/build time
- [ ] Seed CLI spawn from `main.ts` (tsx) resolves within backend workspace
- [ ] NotificationsModule→AiModule (digest) has no cycle
- [ ] Web Push public key exposure via `/notifications/push/vapid`