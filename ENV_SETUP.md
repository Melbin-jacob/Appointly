# ENV_SETUP.md

## 1. Environment variables

The template is `.env.example` at the repo root (copy to `apps/web/.env.local` and `apps/mobile/.env`). Every value
is validated at boot by the Zod schemas in `packages/shared/src/env.ts` — the app fails fast with the names (never
the values) of missing/invalid vars. Three environments: `local`, `staging`, `production` — separate Supabase,
Stripe (test vs live) and Resend domains.

Supabase uses the **new API keys** (D-05): publishable `sb_publishable_…` (safe in clients) and secret
`sb_secret_…` (server only). JWTs are verified with `auth.getClaims()` against the project's JWKS; there is no JWT
secret in our env.

| Var | Where | Notes |
|---|---|---|
| `NEXT_PUBLIC_APP_URL` | web | `http://localhost:3000` locally |
| `NEXT_PUBLIC_SUPABASE_URL` | web | |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | web | `sb_publishable_…` (local CLI prints it) |
| `NEXT_PUBLIC_SENTRY_DSN` | web | optional; Sentry off when empty |
| `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST` | web | Phase 3 |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | web | Cloudflare Turnstile site key for the `/book/[slug]` code step. Blank = no widget (local dev, tests); set it together with `TURNSTILE_SECRET_KEY` in production |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | web | Phase 5 |
| `SUPABASE_SECRET_KEY` | server | `sb_secret_…`; register-business, invites, public booking writes, webhooks, cron |
| `DATABASE_URL` | CI/migrations only | |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_ID_OWNER`, `STRIPE_PRICE_ID_STAFF_SEAT` | server | Phase 5 |
| `TRIAL_DAYS` | server | `14` (D-12). Display/Stripe only: the trial actually granted at signup comes from SQL `app_private.trial_days()` — change both together |
| `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO` | server | Phase 2. Blank = emails are skipped and logged (local dev/tests); invites still return a copyable link |
| `MAILPIT_URL` | server | Local dev only (e.g. `http://127.0.0.1:54324`): with no `RESEND_API_KEY`, app emails (booking codes, notifications) are delivered to the stack's Mailpit instead of skipped. Ignored when `VERCEL_ENV=production`; never set it on Vercel |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | server | optional; blank disables SMS globally. Even when set, a text goes out only if the platform admin enabled SMS for the business, the customer consented and the number is E.164 |
| `EXPO_ACCESS_TOKEN` | server | Expo push (enhanced security); optional — push works without it unless enhanced security is on in Expo |
| `CRON_SECRET` | server | random ≥32 bytes (`openssl rand -hex 32`); Vercel Cron sends it as `Authorization: Bearer`. Cron routes answer `503` without it |
| `INVITE_TOKEN_PEPPER` | server | HMAC key for invite tokens, booking manage links, email codes and verification tokens (`openssl rand -hex 32`). **Required** for invite and public booking endpoints (`503` without it). Rotating it invalidates every outstanding link |
| `INVITE_TTL_DAYS` | server | `14` |
| `TURNSTILE_SECRET_KEY` | server | Cloudflare Turnstile secret for `POST /public/verify/start`. Blank = check skipped, except when `VERCEL_ENV=production` (then `503`) |
| `VERCEL_ENV` | server | set by Vercel; `production` makes Turnstile mandatory |
| `SENTRY_DSN` | server | optional |
| `SENTRY_AUTH_TOKEN` | CI | source maps |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | server | **required** in staging/prod: shared rate-limit counters (REST API, any region close to `yul1`). Blank = in-memory per instance (local dev); production logs an error |
| `PLATFORM_ADMIN_EMAILS` | server | comma list; role granted only if the email is confirmed |
| `EXPO_PUBLIC_API_BASE_URL` | mobile | `http://<LAN-IP>:3000/api/v1` on devices |
| `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | mobile | |
| `EXPO_PUBLIC_SENTRY_DSN` | mobile | optional |
| `EXPO_PUBLIC_APP_URL` | mobile | deep links / share links |
| `EXPO_PUBLIC_EAS_PROJECT_ID` | mobile | |
| `APPLE_TEAM_ID`, `ASC_APP_ID`, `GOOGLE_SERVICES_JSON` | EAS secrets | never in repo |
| `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `EXPO_TOKEN`, `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_PROJECT_REF_STAGING`, `SUPABASE_PROJECT_REF_PROD` | GitHub Actions secrets | |

`EXPO_PUBLIC_*` and `NEXT_PUBLIC_*` are bundled into clients: **never** put a secret in them. Never log env values.

Brand values (product name, domain, bundle id, scheme, support emails) are **not** env — they live in
`packages/shared/src/brand.ts` (D-07).

## 2. Service setup (do in this order)

### 2.1 Supabase (Auth + DB + Storage + Realtime)
- [ ] Create projects `appointly-staging`, `appointly-prod` in **Canada (Central)** (D-13).
- [ ] Auth → Providers: Email only, "Confirm email" ON (D-10). Site URL = `NEXT_PUBLIC_APP_URL`; redirect URLs
      `/auth/callback`, `/auth/confirm`, `/join/*`, `<scheme>://auth`.
- [ ] Auth → JWT signing keys: migrate to asymmetric keys; API keys: create publishable + secret keys.
- [ ] Auth → Email templates: paste `supabase/templates/{confirmation,recovery,email_change}.html` (same files the
      local stack uses via `config.jsonc`). They link to `<site>/auth/confirm?token_hash=…&type=…`, so links work
      when opened in another browser or device (no PKCE verifier needed). Custom SMTP via Resend.
      Paste the **subjects** too, exactly as in `config.jsonc` (`auth.email.template.*.subject`): they and the
      bodies branch on the account's language (`.Data.locale`, D-19).
- [ ] Auth → Passwords: minimum length 10, "letters and digits" (matches `passwordSchema` and `config.jsonc`).
- [ ] `pnpm supabase login && pnpm supabase link --project-ref <ref>`; `pnpm supabase db push`.
- [ ] Storage buckets (created by migration): `logos` (public read), `staff-photos` (public read, owner/self
      write, 2MB, image/* only).
- [ ] Extensions (created by migration): `btree_gist`, `pgcrypto`, `citext`.
- [ ] Enable PITR/backups on prod; Realtime for `appointments`, `notifications` (migration adds them to the
      publication).
- [ ] Run `pnpm test:rls` against staging before first release.

### 2.2 Vercel (web + API + cron) — **Pro plan** (D-09)
- [ ] Import repo; root `apps/web`; framework Next.js; Node 24; function region `yul1` (Montréal).
- [ ] Add env (web + server rows above) to Preview and Production separately.
- [ ] Domains: apex, `www`.
- [ ] Set `CRON_SECRET` in Production (cron routes answer `503` without it). Schedules are committed in
      `apps/web/vercel.json` (all `GET`, Vercel adds `Authorization: Bearer $CRON_SECRET`; crons run on
      Production deployments only): `pending-holds` and `showup-prompts` every 5 min · `reminders` and
      `push-receipts` hourly · `trial-expiry` and `expire-invites` daily. Check Vercel's current plan limits
      before relying on sub-daily crons. Manual run: `curl -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/cron/<job>`.

### 2.3 Stripe (payments)
- [ ] Account: Canada, CAD; enable Stripe Tax.
- [ ] Products/prices: owner (flat monthly) + staff seat (flat monthly, quantity) per D-12; IDs into env.
- [ ] Customer Portal: cancel, payment method update, invoices.
- [ ] Webhook `https://<domain>/api/v1/webhooks/stripe`: `checkout.session.completed`,
      `customer.subscription.created|updated|deleted`, `invoice.payment_failed|succeeded`.
      Local: `stripe listen --forward-to localhost:3000/api/v1/webhooks/stripe`.
- [ ] Live keys only after legal text matches pricing.

### 2.4 Resend (email)
- [ ] Add domain, SPF/DKIM/DMARC, verify. API key. Templates: copy in `packages/shared/src/copy`, rendered by `apps/web/src/server/notify/templates.ts`.
- [ ] Deliverability (mail-tester ≥ 9/10): invite, booking received, accepted, declined, 24h reminder, trial expiry,
      booking verification code.

### 2.5 Twilio (SMS, optional/opt-in)
- [ ] Canadian toll-free verification / 10DLC as applicable; set env, or leave blank to disable. Per-business
      `sms_enabled` toggled by platform admin endpoint only.
- [ ] CASL: store customer SMS consent timestamp; include STOP language.

### 2.6 Push notifications (Expo / FCM / APNs)
- [ ] `npx eas-cli login`; `eas init` (sets `EXPO_PUBLIC_EAS_PROJECT_ID`).
- [ ] Android: Firebase project → app with the bundle id from `brand.ts` → `google-services.json` as EAS file
      secret; FCM v1 key via `eas credentials`.
- [ ] iOS: Apple Developer account → `eas credentials` (APNs key). Capability: Push Notifications.
- [ ] `EXPO_ACCESS_TOKEN` with enhanced push security.
- [ ] Test on a physical device.

### 2.7 Sentry & PostHog
- [ ] Sentry projects web, mobile (EU/US region choice per D-13 review); DSNs into env; source maps in CI.
- [ ] PostHog project (EU or US cloud; D-13 review); its project API key → `NEXT_PUBLIC_POSTHOG_KEY` and the
      ingest host (e.g. `https://us.i.posthog.com`) → `NEXT_PUBLIC_POSTHOG_HOST`. Events are sent from the server
      only (D-21); blank key = no analytics.

### 2.8 Mobile builds — App Store & Google Play
- [ ] `apps/mobile/app.config.ts` reads name, slug, bundle id, scheme from `brand.ts`; permissions (photos for staff
      photo; notifications); `runtimeVersion` policy; `updates.url` (EAS Update).
- [ ] `eas.json` profiles: `development`, `preview` (staging API), `production` (store, prod API, autoIncrement).
- [ ] Apple: enroll, App ID, App Store Connect app, privacy nutrition labels, support + privacy URLs, review demo
      account, in-app account deletion.
- [ ] Google Play: developer account, app, Data safety form, account-deletion URL, content rating, internal track
      first.
- [ ] Build & submit: `eas build -p ios|android --profile production` · `eas submit -p ios|android --latest`.
- [ ] Assets: icon 1024², adaptive icon, splash, screenshots, store listing (+ locales).
- [ ] Universal links: set `APPLE_TEAM_ID` and `ANDROID_CERT_SHA256` (Play Console → App signing: the app signing
      and upload key SHA-256, comma-separated) on the web; it then serves `/.well-known/apple-app-site-association`
      and `/.well-known/assetlinks.json` for `/join/*`. Blank = both answer 404. Booking links stay on the web.

### 2.9 Local development
```bash
nvm use                       # Node 24
corepack enable               # pnpm from package.json "packageManager"
pnpm install
cp .env.example apps/web/.env.local   # then fill from `pnpm supabase status`
pnpm supabase start           # needs Docker
pnpm supabase db reset        # migrations + demo seed (sign in as mike@example.com / demo-pass-2026)
pnpm db:types
pnpm dev                      # web on :3000
pnpm --filter mobile start    # Expo
```
E2E: with the stack running, `pnpm e2e` builds and starts the web app on :3000 (it must be 3000 — the stack's auth
`site_url`) and drives it with Playwright; confirmation emails are read from Mailpit (:54324). The e2e server also gets
the stack's local secret key, `MAILPIT_URL` and fixed test-only `CRON_SECRET` / `INVITE_TOKEN_PEPPER` values
(`apps/web/playwright.config.ts`), so `e2e/phase2-booking-loop.spec.ts` can run the whole booking → decision →
show-up loop over HTTP (Phase 2 gate). If your Playwright
browser build differs from the pinned `@playwright/test`, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to a Chromium binary.
Without Docker, `pnpm test:rls` (`scripts/test-rls.sh`) runs the migrations + pgTAP tests against a plain local PostgreSQL with
a minimal Supabase auth shim (CI still runs the real Supabase stack).
