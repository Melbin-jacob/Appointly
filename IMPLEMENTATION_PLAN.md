# IMPLEMENTATION_PLAN.md

Tick `- [x]` when done AND verified with the commands in `CLAUDE.md`. 🔒 = blocked on an open decision
(`docs/DECISIONS.md` → "Still open") — ask the user first.

## Phase 1 — Repo, tooling, baseline schema & Auth
- [x] Docs: PDFs → Markdown; `docs/PRD.md`, `docs/HANDOFF.md`, `docs/DECISIONS.md`; `legacy/appointly-admin.html`,
      `legacy/backend-v1/` (excluded from lint/build); `CHANGELOG.md`
- [x] `.gitignore`, `.nvmrc`, `.editorconfig`, `LICENSE` (private notice), `.env.example`
- [x] pnpm workspace + Turborepo (`apps/*`, `packages/*`), root scripts from CLAUDE.md
- [x] `packages/config`: tsconfig (strict, noUncheckedIndexedAccess), eslint (no-any, import order), prettier
- [x] Husky + lint-staged + commitlint (Conventional Commits)
- [x] Scaffold `packages/shared` (errors, brand, env, query keys, copy, schemas), `availability`, `ui-tokens`, `db`
      with vitest
- [x] `packages/availability`: port HANDOFF §6.1 + all listed test cases (Marcus 3:30–5:00, 45-min grid, special
      days, 9 PM close, closed days, 3:45 PM on 4:00 close) + property tests
- [x] `ui-tokens`: gold/ink/paper tokens, light + dark → CSS vars, Tailwind theme, RN theme
- [x] `packages/shared/src/env.ts` Zod env validation for web/server/mobile
- [x] Supabase local (`supabase init`), baseline migration (PRD §4.1 fixes + §4.3 + D-01/D-02), RLS on every table,
      pgTAP tests (owner / staff / public / cross-tenant), seed placeholder
- [x] Scaffold `apps/web` (Next.js 16, Tailwind 4, App Router) and `apps/mobile` (Expo SDK 58 + expo-router, TS)
- [x] `withApi()` handler wrapper (auth, Zod, error mapper, request id) + `requireRole()` + membership resolution
- [x] `/auth/register-business` + `/me` endpoints + tests
- [x] Auth (web): signup, login, logout, reset password, email verification, session proxy/middleware
- [x] Auth (mobile): Supabase client with SecureStore, login/signup/reset screens
- [x] Sentry wired in web, mobile, API (no-op without DSN, PII scrubbing)
- [x] GitHub Actions CI: install → typecheck → lint → test → build (cached) + pgTAP job
- [x] Supabase auth email templates (token-hash links) — `supabase/templates/`
- [x] Phase 1 gate (web): CI green; sign up → email confirm → create business → empty dashboard, plus password
      reset — Playwright e2e against local Supabase + Mailpit, desktop and 400px (`apps/web/e2e`)
- [ ] Phase 1 gate (mobile): same flow on an Expo dev build (device run; Maestro flow lands in Phase 4)
- [x] Regenerate `packages/db/src/database.types.ts` with `pnpm db:types` and make the CI types-drift step blocking
- [ ] Mobile: `expo-doctor` (needs network to the Expo API; not run in the build container)

## Phase 2 — Core database & API
- [x] Triggers: rating refresh, reliability counters on `no_show`/late cancel
- [x] Seed "Mike's Luxury" (Devon K., Marcus B., Aisha M.), services, hours, sample bookings incl. a repeat no-show
      client
- [x] `pnpm db:types`; `packages/db` mappers (snake↔camel) for all tables
- [x] Zod schemas for every ARCHITECTURE.md endpoint in `packages/shared`
- [x] Business/hours/special-days/services/policy endpoints + tests (logo upload ships with the staff photo upload)
- [x] Staff endpoints (profile, hours, time off, services, photo signed upload) + business logo upload + storage
      buckets + tests
- [x] Invites: create (hashed token, TTL), lookup, resend, revoke, accept (secret-key txn) + tests
- [x] Appointments: list, create (admin), reschedule, decision, cancel, show-up, pending/mine, showup-due +
      state-machine tests
- [x] Pending holds (D-02): escalation + expiry job + tests
- [x] Clients, notes/tags/block, reliability, CSV export
- [x] Calendar + analytics endpoints
- [x] Public endpoints: business profile, availability, booking (idempotent), cancel-by-token, waitlist, review
      (+ D-14 email code verification; booking notifications land with the notifications service)
- [x] Concurrency test: parallel requests/accepts of overlapping bookings → exactly one succeeds, other `SLOT_TAKEN`
- [x] Notifications service: email (Resend templates), push (Expo, receipts + dead-token pruning), SMS gate
      (`sms_enabled`) + `notifications` rows (each in the recipient's language, D-19). Tracked gaps:
      reschedule notice to the customer; `checkPushReceipts` runs from the cron item
- [x] Cron routes (`GET /api/cron/*`: reminders, showup-prompts, pending-holds, trial-expiry, expire-invites,
      push-receipts)
      secured by `CRON_SECRET`, idempotent, batched
- [x] Rate limiting (Upstash) + input size limits on public routes
- [x] OpenAPI/typed client generated from Zod → `packages/shared/api-client` (`ENDPOINTS` registry, `api.call`,
  `GET /api/v1/openapi.json`, route↔registry drift test)
- [ ] Hosted Supabase staging (ca-central-1) + Sentry projects created; migrations pushed
- [x] Phase 2 gate: `test`, `test:rls` green; HTTP smoke of full booking → decision → show-up loop
  (`apps/web/e2e/phase2-booking-loop.spec.ts`, runs in CI's e2e job)

## Phase 3 — Web MVP
- [x] App shell: sidebar/topbar, theme toggle (system + explicit), responsive drawer ≤680px, RTL-ready
  (`components/shell/`; nav entries are added as each screen ships)
- [x] Onboarding wizard: hours → services → staff → share link/QR (`/admin/setup/*`; new businesses land there,
  dashboard card until the shop has a service and a team member)
- [x] Dashboard (stats, upcoming, pending count): today's revenue / appointments, 30-day no-show rate, rating;
  Today / Upcoming / Pending tabs with risk badge (mini month calendar moves to the Calendar item)
- [x] Appointments: tabs (pending, confirmed, done/no-show, declined, expired), detail drawer, risk badge,
      "⏳ Waiting for X" + "Decide myself" (+ Cancelled tab; drawer records/corrects show-up and cancels)
- [x] New/Edit booking modal with availability-aware time picker and server-side error mapping (`SLOT_TAKEN`,
      `SHOP_CLOSED`, `STAFF_OFF`) (+ `GET /availability` for members; shared `bookingFormSchema`)
- [x] Calendar: staff-name chips + colours, same-slot grouping, pending dashed, closed shaded, multi-slot
      continuation, week nav, Sunday/any open day; mini month calendar (PRD §2.1 dashboard)
      (+ `GET /calendar/month`; chips open the booking drawer; no-shows left off the grid)
- [x] Clients list/detail (history, reliability, notes, tags, block) (+ search, CSV export download)
- [x] Staff page: list, add, edit, photo upload, invite modal, pending invites (copy/resend/revoke), remove access
      (two-tap) (+ owner `POST /staff/:id/photo-upload`; copy a pending invite's link = "Send new link", since
      stored invites keep only a token hash)
- [x] Services page (CRUD, staff assignment) (+ icon, category, clean-up time; remove = deactivate with
      Restore; "Any team member" leaves staff self-service assignments untouched; ordering not editable yet)
- [x] Settings: business profile, hours per weekday, slot length, special days, cancellation policy, SMS status
      (+ logo upload, time zone; policy edits notice/stated fee/text, deposit kept as stored — open decision;
      SMS is status only)
- [x] Preview staff portal (admin) using sample data (`/admin/staff/preview`, same screens via `previewSource`)
- [x] Staff portal `/staff`: Requests, Appointments, Hours & time off, Services, Profile + show-up prompt (bottom
      card, ✓/✕, aria-labels) (+ Booking updates from own recent decisions; "any team member" services locked
      ticked; staff are routed `/admin` → `/staff`)
- [x] `/join/[token]` flow (lookup → signup/login → profile + hours → accept)
- [x] Public booking `/book/[slug]` (service → staff → date → free times → details → confirm page), manage/cancel by
      token
- [x] Booking page extras on the existing APIs: waitlist form when a day has no free times (`public.joinWaitlist`),
      review form on the manage page once a booking is completed (`public.submitReview`) — plus the owner
      Waitlist page (`waitlist.list` / `waitlist.update`) and one review-request email per completed visit (D-16)
- [x] Waitlist offers: email waiting customers when a matching time frees up (cancel / decline / expiry), with a
      claim link; everyone at once, first to book wins, one offer per entry per day (D-20)
- [x] Embeddable widget build (`dist/widget.iife.js`) + demo page (loader + iframe, D-15; served at `/widget.js`)
- [x] Marketing landing, pricing page (with calculator), legal pages (Terms, Privacy, Cancellation) as a corrected
      draft with a "pending legal review" banner and `noindex` (D-17)
- [ ] 🔒 Lawyer review of the legal pages (D-17 open points); then remove the draft banner and `noindex`
- [x] Realtime wiring (decisions/outcomes appear live) via query invalidation (`LiveUpdates`, shared
      `appointmentsSubscription` / `appointmentChangeKeys`)
- [x] Empty/loading/error states for every screen; a11y pass (focus traps, labels, contrast) — D-18; axe scan
      `e2e/phase3-a11y.spec.ts`, failing-API + focus checks `e2e/phase3-states.spec.ts`
- [ ] i18n: all 9 locales (D-11), RTL for Arabic on web — D-19, in stages:
  - [x] Stage 1: infrastructure (shared copy + plurals + `Intl` per locale, request locale, picker, saved choice on
        cookie + account, `customers.locale`, every email / alert / auth email in the recipient's language,
        legal pages English with a note) + **French** draft (`packages/shared/src/copy/fr.ts`),
        `e2e/phase3-i18n.spec.ts`
  - [x] Stage 2: es, pt, pl, ar (RTL check on every screen), hi, ta, zh drafts; add each to `AVAILABLE_LOCALES`
    (all nine offered; auth email templates in all nine; e2e: Arabic owner screens + every language's landing,
    booking page and dashboard: axe, no sideways scroll at 400 px)
  - [x] Stage 3: mobile wiring (Phase 4 i18n item): `LocaleProvider` (saved choice in SecureStore, else device
        language), account language adopted at sign-in and set at sign-up, picker on sign-in / sign-up / home,
        Zod messages, `I18nManager` right-to-left for Arabic (applies on next launch)
  - [ ] 🔒 Native-speaker review of each draft: fr (first, Quebec), es, pt, pl, ar, hi, ta, zh
  - [ ] 🔒 French versions of the legal pages after the lawyer review (Quebec; D-19 open point)
- [x] PostHog analytics events (signup, first_service, first_staff_invite, invite_accepted, first_booking,
      no_show_marked), server only, no cookies (D-21); `trial_to_paid` is sent from the Stripe webhook (Phase 5)
- [x] Playwright e2e: signup→setup→invite→join→book→staff accept→show-up no-show→badge appears on next booking
      (`e2e/phase3-journey.spec.ts`; the badge shows for the staff member deciding and for the owner)
- [ ] Phase 3 gate: e2e + lighthouse ≥ 90 perf/a11y on /book — checks built and passing in CI (Playwright project
      `lighthouse`, `e2e/lighthouse/book.lh.spec.ts`; first run: mobile 99/100, desktop 100/100). Tick once the
      open Phase 3 items above (i18n, PostHog events, waitlist offers) are done; the lawyer review is tracked
      separately

## Phase 4 — Mobile MVP
- [x] Navigation (expo-router): role-based tabs (owner vs staff): `/` routes by the active membership's role to
      `/owner` (Dashboard, Calendar, Appointments, Clients, More) or `/staff` (the web portal's five sections);
      no business → onboarding. Text-only tabs until an icon set is added
- [x] Shared API client + query hooks from `packages/shared`; offline-tolerant caching (persisted queries; never
      silently queue decision/show-up mutations offline): 24 h AsyncStorage cache, wiped at sign-out; mutations
      fail at once offline (`src/lib/query-client.ts`)
- [ ] Owner screens: Dashboard, Appointments (+ New/Edit booking with `bookingFormSchema` and `GET /availability`),
      Calendar (week grid + mini month: `GET /calendar`, `GET /calendar/month`), Clients (list/search, detail with
      notes, tags, block), Staff (list, add/edit with `staffFormSchema` + photo via `POST /staff/:id/photo-upload`,
      invite, resend/revoke, two-tap remove), Services (`serviceFormSchema` + `toServiceInput`, restore),
      Settings (`businessProfileFormSchema`, `HoursForm` equivalent, `specialDayFormSchema`, `policyFormSchema`,
      logo upload, SMS status), Preview staff portal (`buildPreviewData`), Waitlist (`waitlist.list` /
      `waitlist.update`: contacted, booked, remove), Billing status, Notifications
  - [x] Dashboard (figures + Today / Upcoming / Pending) and Appointments (six tabs, Load more, pending routing
        with ✓ / ✕ and Decide myself)
  - [x] Booking details (`/booking/[id]`, loaded by id): contact, reliability, notes; decide with a message,
        show-up and correction, cancel with reason / late cancel
  - [x] New booking and Edit booking (`/booking/form`, `?id=` edits): client search or new, service, team
        member, a 60-day day strip and free times from `GET /availability`; taken times land on the time field
  - [x] Calendar: week grid from the shared `buildCalendarGrid`, scrolls sideways, chips open the booking; week
        buttons instead of the web mini month
  - [x] Clients: search, badge, tags, blocked; client detail with tags, block, notes and history. Gap: CSV
        export stays web-only (needs a share-sheet dependency)
  - [x] Services (from More): list, add / edit (duration, clean-up, price, who can do it), two-tap remove,
        restore hidden ones
  - [x] Staff (from More): team list, add / edit, invite with share sheet and email app, resend, revoke,
        two-tap remove access. Gap: no photo upload, and colour is a hex field (both need new pickers)
  - [x] Settings (from More): profile, weekly hours and slot length, special days, cancellation policy, SMS
        status. Gap: no logo upload; times are typed (09:00 or 9:00 AM) and the time zone is a text field
  - [x] Waitlist (from More): open / closed, mark contacted or booked, two-tap remove, restore
  - [x] Notifications (from More): in-app list, newest first; tapping a booking one marks it read and
        opens it. Gap: the web has no notifications inbox yet
  - [x] Preview staff portal (Staff → Preview): the staff screens with sample data (`previewSource`), one
        screen with a section switch; nothing is saved
  - [x] Billing status: trial end date, and a "booking is paused" note (web + mobile dashboards) once the
        trial ends or a plan lapses. Plans, upgrade and seats come with the Phase 5 billing UI
- [x] Staff screens: Requests (accept/decline with warnings), Appointments, Hours & time off, Services, Profile.
      Gap: no photo picker/resize on mobile yet (staff change their photo on the web)
  - [x] Portal seam shared (`packages/shared/src/portal`: `liveSource(api, businessId)`, `previewSource`,
        `buildPreviewData`); Requests (accept / decline, warnings, booking updates), Appointments, show-up card
  - [x] Hours & time off (typed times and dates), Services I offer, Profile (no photo)
- [x] Join flow via deep link `<scheme>://join/<token>` / universal link (`/join/*` only; web serves the
      `.well-known` files from `APPLE_TEAM_ID` / `ANDROID_CERT_SHA256`). Opened signed out: the token is kept on
      the device and Home returns to it after sign-in or sign-up
- [ ] Accessibility pass on mobile (D-18): VoiceOver/TalkBack labels, 44 pt targets, Dynamic Type, reduced
      motion; error states with Try again
- [x] Realtime on mobile: same `appointmentsSubscription` / `appointmentChangeKeys`, set the token before
      joining, refetch on reconnect and on app foreground (`useLiveUpdates`, mounted in the role tabs)
- [ ] Links to Terms and Privacy (`/legal/*` on the web) in sign-up and settings (store requirement; D-17)
- [x] Push: register token (`/devices`, after sign-in; unregistered at sign-out), taps open the right screen
      (staff → Requests with the show-up card, owner → the booking), foreground banners, a push refreshes the data. The show-up question is
      the card at the top of Requests (no separate modal).
      `expo-notifications` added (the Expo push client; nothing smaller does it)
- [ ] Share link + QR screen; booking link copy
- [ ] Setup wizard after registration (hours → services → team → share), web parity with `/admin/setup`
- [ ] Theme (light/dark) from `ui-tokens` + explicit System/Light/Dark choice (web parity); RTL support for Arabic
- [x] i18n: use the shared copy + `getCopy(locale)` from the device language and the account's saved language
      (D-19 stage 3); Zod messages via `translateValidation` (screens added later use `useCopy()` too)
- [ ] In-app account deletion (App Store / Play requirement)
- [ ] Mobile unit tests for hooks/logic; Maestro flows (login, accept request, show-up)
- [ ] EAS profiles (`development`, `preview`, `production`); first internal builds iOS + Android
- [ ] Web/mobile parity table in this file: every web feature ↔ mobile status
- [ ] Phase 4 gate: TestFlight + Play internal build installed on real devices; push received; Arabic on a
      device: right-to-left after the restart the picker asks for, and on first launch with an Arabic device

## Phase 5 — Payments, security & GTM polish
- [ ] Stripe: products/prices (CAD, flat, D-12), checkout, portal, webhook with idempotency table, Stripe Tax 🔒;
      the webhook calls `track('trial_to_paid', businessId)` when a trial becomes active (D-21)
      (first-invoice + card-upfront details)
- [ ] Subscription state machine (trialing→active/past_due/canceled/restricted) + read-only enforcement
      (`SUBSCRIPTION_INACTIVE`) + tests
- [ ] Billing UI (web + mobile): status, upgrade, manage, seats
- [ ] Trial banner/emails; expiry cron tests
- [ ] Security review: RLS audit, secret-key usage grep, secrets scan (gitleaks), dependency audit, headers (CSP,
      HSTS, frame-ancestors for widget exceptions), CORS policy per ARCHITECTURE §2
- [ ] Zod/size limits on every endpoint; file upload type/size checks; signed URL expiry
- [ ] Abuse controls (D-14): rate limits, Turnstile CAPTCHA + email one-time code on public booking,
      disposable-email heuristics
- [ ] Privacy/compliance: consent capture (CASL), data export/delete (PIPEDA, Quebec Law 25), retention jobs (2-yr
      appointments, 90-day post-cancel), cookie banner for analytics 🔒 (retention periods, legal entity)
- [ ] Platform admin endpoints + minimal internal page; audit log
- [ ] Load test (k6): availability + booking at 50 rps; fix N+1/indexes
- [ ] Observability: alerts (5xx rate, cron failures, webhook failures), uptime monitor, status page
- [ ] Backups/restore drill on prod; migration rollback notes
- [ ] SEO: metadata, sitemap, OG images for `/book/[slug]`
- [ ] Store submission assets and listings; review-demo accounts; privacy labels/Data safety
- [ ] Onboarding checklist in-app, help center, support inboxes (support@, billing@, privacy@, legal@)
- [ ] Beta with 3–5 shops (Mike's Luxury first); triage feedback list
- [ ] Run `/review-and-ship`; resolve all blockers
- [ ] Production deploy (web, API, cron on Vercel Pro), mobile store release, DNS/SPF/DKIM/DMARC verified
- [ ] Post-launch: monitor 48h, tag release, update CHANGELOG and PRD
