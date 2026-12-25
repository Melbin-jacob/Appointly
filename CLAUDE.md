# CLAUDE.md — Appointly

Multi-tenant appointment-booking SaaS (barbers, salons, vets, workshops). Web + mobile.
Product spec: `docs/PRD.md`. Prior handoff + legacy logic: `docs/HANDOFF.md`, `legacy/appointly-admin.html`
(behaviour reference only — port behaviour, never copy its architecture).
Architecture/API: `ARCHITECTURE.md`. Env: `ENV_SETUP.md`. Task tracker: `IMPLEMENTATION_PLAN.md`.
Decisions log: `docs/DECISIONS.md` (answers to PRD §7.3 / HANDOFF §7.3 — read before building).

## Stack
pnpm + Turborepo · Node 24 LTS · TypeScript 6 strict · Next.js 16 (App Router, React 19) · Expo SDK 58 (React Native,
expo-router) · Supabase (Postgres, Auth, Storage, Realtime) · Zod 4 · TanStack Query 5 · Zustand (UI-only state) ·
Tailwind 4 (web) / `StyleSheet` with shared tokens (mobile; no NativeWind) · Stripe · Resend · Twilio (opt-in) ·
Expo Push · Sentry · PostHog · Vitest + Playwright + Maestro (jest-expo for RN components).

## Layout
```
apps/
  web/          Next.js: marketing, /book/[slug], /admin, /staff, /join/[token], app/api/v1/**, app/api/cron/**
  mobile/       Expo app (owner + staff roles, expo-router)
packages/
  shared/       Zod schemas, DTO types, constants, error codes, copy, brand config, env schemas
  availability/ Pure TS free-time engine (no I/O). Used by web, mobile, API
  ui-tokens/    Colour/type/spacing tokens → CSS vars, Tailwind theme, RN theme
  db/           Supabase generated types, row↔DTO mappers
  widget/       Embeddable booking widget loader (→ /widget.js; frames /book, D-15)
  config/       eslint, tsconfig, prettier presets
supabase/
  migrations/   Timestamped SQL (never edit applied files)
  seed.sql      "Mike's Luxury" demo (Devon K., Marcus B., Aisha M.)
  tests/        pgTAP RLS tests
legacy/         Read-only prototype + v1 backend. Excluded from builds/lint
docs/           PRD.md, HANDOFF.md, DECISIONS.md
```

## Brand / rename
Product name, domain, support emails, bundle id, deep-link scheme live **only** in `packages/shared/src/brand.ts`.
Never hard-code "Appointly", `appointly.com` or `com.appointly.app` elsewhere in code (docs/copy files excepted).

## Commands (run before declaring any task done)
```
pnpm install
pnpm typecheck                 # turbo: tsc --noEmit in every package
pnpm lint                      # eslint, zero warnings
pnpm test                      # vitest unit (availability, shared, api handlers)
pnpm test:rls                  # pgTAP RLS tests (supabase test db; falls back to local Postgres + shim without Docker)
pnpm build                     # turbo build web + packages
pnpm --filter web test:int     # API route handlers vs local Supabase (real tokens + RLS) — needs `supabase start`
pnpm e2e                       # playwright (web) — needs `pnpm supabase start`
pnpm --filter mobile test      # jest-expo for mobile logic
pnpm --filter mobile exec expo-doctor
pnpm db:types                  # regenerate packages/db types after migrations
pnpm supabase db reset         # apply migrations + seed locally
```
Minimum gate for any PR-sized change: `typecheck`, `lint`, `test`, plus `test:rls` if SQL changed, `test:int` if an
API route changed and `e2e` if a user flow changed.

## Coding standards
- **TS**: `strict`, `noUncheckedIndexedAccess`, no `any` (use `unknown` + Zod parse), no `@ts-ignore` (use
  `@ts-expect-error` with reason). No non-null `!` outside tests.
- **Naming**: files `kebab-case.ts`; React components `PascalCase.tsx`; hooks `useThing`; Zod schemas `thingSchema`,
  types `Thing = z.infer<typeof thingSchema>`; DB columns `snake_case`, API JSON `camelCase` (map in one place:
  `packages/db`). Constants `SCREAMING_SNAKE`.
- **IDs, not names**: reference staff/clients/services by UUID. Never match by display name (the prototype did; that
  was a defect).
- **Time**: store `timestamptz` UTC; business has IANA `timezone`; availability math uses minutes-from-midnight in the
  business zone via the `availability` package only. Weekday convention everywhere: **0 = Monday … 6 = Sunday**.
  Never `new Date(string)` on display text.
- **Validation**: every API input and output parsed with a schema from `packages/shared`. Same schema for forms
  (react-hook-form + zodResolver) on web and mobile.
- **API contract**: every `/api/v1` route has an entry in `packages/shared/src/endpoints.ts` (drift test enforces it);
  clients call `api.call('<name>', …)`, not hand-written paths.
- **State**: server state = TanStack Query (keys in `packages/shared/src/query-keys.ts`); Zustand only for ephemeral
  UI/session; no server data copied into Zustand. Realtime events invalidate queries, they don't mutate caches by hand.
- **API errors**: all routes return `{ error: { code, message, details? } }` with correct HTTP status. Codes live in
  `packages/shared/src/errors.ts` (e.g. `SLOT_TAKEN`, `SHOP_CLOSED`, `STAFF_OFF`, `INVITE_EXPIRED`, `FORBIDDEN`,
  `VALIDATION`, `SUBSCRIPTION_INACTIVE`). Wrap handlers with `withApi({ auth, schema, handler })`; never hand-roll
  try/catch per route. Never leak SQL/Stripe errors to clients; log with request id.
- **Client error handling**: one `ApiError` class; UI maps `code` → user copy from `packages/shared/src/copy`.
  Optimistic updates must roll back on failure.
- **Auth/authz**: RLS is the security boundary; route handlers additionally check role via `requireRole()`. The
  active business comes from the `X-Business-Id` header and is checked against the caller's memberships — never
  trusted from the body. Service-role (secret key) client only in `server-only` modules (webhooks, cron, invite
  acceptance, public booking writes in `server/public-booking.ts`). Multi-row writes that must be atomic go through SQL RPCs (e.g. `register_business`).
- **UI**: use tokens from `packages/ui-tokens`; support light + dark; ≥16px gutters; works at 400px; RTL-safe
  (logical CSS properties: `ms-`/`me-`/`ps-`/`pe-`, `start`/`end`); ✓/✕ icon buttons need `aria-label`; all user text
  escaped (React default; never `dangerouslySetInnerHTML`).
- **Copy**: strings in `packages/shared/src/copy` / i18n files, not inline. Keep established microcopy from
  `docs/PRD.md` §5.4.
- **Commits**: Conventional Commits; small, reviewable.

## Business rules that must not regress
- Pending request is addressed to ONE staff member; owner may override ("Decide myself").
- **First come, first served**: `pending`, `accepted` and `completed` bookings all block time. A pending hold expires
  (see `docs/DECISIONS.md` D-02): escalates to the owner after 12 h, auto-expires at min(24 h, start time).
- Double-booking prevented by DB `EXCLUDE` constraint; handle violation as `SLOT_TAKEN`.
- Special day beats weekday hours. Slot lengths ∈ {15,30,45,60}.
- Show-up prompt goes to the assigned staff member at start+5 min; answer updates client reliability (red badge ≥2
  no-shows).
- Reliability is per business, keyed by customer id.

## DO NOT
- Do not port the prototype's runtime (`claude.use('db')`, DOM-as-database, `localStorage` as source of truth,
  string-derived `apptKey`).
- Do not add `moment`, `redux`, `axios`, `lodash` (whole), `enzyme`, `react-native-paper`, or a second UI kit. Use
  `date-fns`/`@date-fns/tz`, `fetch` wrapper, TanStack Query.
- Do not put the Supabase **secret/service-role** key, Stripe secret, Twilio token or Resend key in any
  `NEXT_PUBLIC_*` / `EXPO_PUBLIC_*` var or in mobile code.
- Do not write raw SQL strings in route handlers; use typed helpers or RPC functions in migrations.
- Do not disable RLS "temporarily", and do not add a table without RLS + a pgTAP test.
- Do not edit applied migrations; add a new one.
- Do not use inline `onClick` strings/HTML-injected handlers or `innerHTML` with data.
- Do not duplicate availability logic in components or SQL; call `packages/availability` (server re-validates + DB
  constraint is final).
- Do not send email/SMS/push from the client; server only.
- Do not commit `.env*` (except `.env.example`), keystores, or `google-services.json` with secrets.
- Do not mark a task done without running the commands above.

## Workflow rules
1. **Plan first.** For any task touching >2 files or any schema/API change: write a short plan (files, schema/API
   deltas, tests) and wait for approval if it deviates from `ARCHITECTURE.md` or opens a new product question. Ask,
   don't guess, on open decisions.
2. **Work from `IMPLEMENTATION_PLAN.md`.** Take the next unchecked item, implement, verify, then tick `- [x]` in the
   same commit.
3. **Tests for core logic**: availability engine, decision/show-up state transitions, invite acceptance, reliability
   counters, billing state machine, every RLS policy (owner / staff / public / cross-tenant). Write the test with or
   before the code.
4. **Docs**: after any API/schema/env/flow change update `ARCHITECTURE.md` / `ENV_SETUP.md` / `docs/PRD.md` in the
   same PR. Add a line to `CHANGELOG.md`.
5. **Web/mobile parity**: any user-facing feature ships on both or is logged in `IMPLEMENTATION_PLAN.md` as a
   tracked gap.
6. Keep PRs small; don't refactor unrelated code; no new dependency without stating why.
7. Before release run `/review-and-ship`.
