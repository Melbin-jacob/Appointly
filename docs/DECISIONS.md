# Decisions log

Answers to the open questions in `docs/PRD.md` §1.6/§7 and `docs/HANDOFF.md` §7.3. Newest at the bottom.
Each entry: id · date · decision · consequence. Anything still open is listed at the end.

| ID | Date | Decision | Consequence |
|---|---|---|---|
| D-01 | 2026-12-17 | **Multi-business membership.** A user can be a member (owner or staff) of several businesses. `staff.user_id` is unique *per business* (`UNIQUE(business_id, user_id)`), not globally. Active business is sent as `X-Business-Id` and checked against memberships. MVP UI assumes one business (first membership). | `/me` returns `memberships[]`. No migration needed to add a business switcher later. |
| D-02 | 2026-12-17 | **First come, first served.** A `pending` request holds its slot. `EXCLUDE` covers `pending`, `accepted`, `completed`. Each pending row has `hold_expires_at = min(created_at + 24 h, starts_at)`; unanswered after 12 h → escalate to owner; at `hold_expires_at` → status `expired`, slot freed, customer emailed. | Replaces PRD §2.3 "pending do not reserve". Expiry cron in Phase 2. |
| D-03 | 2026-12-17 | **Stack:** Node 24 LTS, Next.js 16, React 19, Expo SDK 58, TypeScript 6.0 (typescript-eslint does not support TS 7 yet), Tailwind 4 on web, RN `StyleSheet` + shared tokens on mobile (NativeWind 4 needs Tailwind 3; v5 is RC). | Supersedes "Next.js 14" in older docs. |
| D-04 | 2026-12-17 | **Schema baseline moves to Phase 1**, written fresh in the `public` schema (not `vendors`/`customers`), fixing PRD §4.1 issues and folding in §4.3. Legacy migrations 001–005 are reference only. | One baseline migration; no consolidation step later. |
| D-05 | 2026-12-17 | **Supabase keys:** new publishable (`sb_publishable_…`) / secret (`sb_secret_…`) keys and asymmetric JWT signing keys. Tokens verified with `auth.getClaims()` (JWKS). `SUPABASE_JWT_SECRET` dropped. | Env renamed (see `ENV_SETUP.md`). |
| D-06 | 2026-12-17 | **No hosted staging yet.** Phase 1 runs locally and in CI only. Sentry is wired but no-op without a DSN. | Hosted projects created before Phase 2 gate. |
| D-07 | 2026-12-17 | **Brand:** unify on gold/ink/paper (PRD §5.1 / HANDOFF §6.6) on web and mobile; violet mobile theme dropped. Name/domain/bundle id/scheme in one file: `packages/shared/src/brand.ts`. | Rename = edit one file + store listings. |
| D-08 | 2026-12-17 | **Pending decision is v1 of "who decides":** assigned staff + owner override ("Decide myself"). | As PRD §2.2 D. |
| D-09 | 2026-12-17 | **Cron:** `GET /api/cron/<job>` (outside `/api/v1`), `Authorization: Bearer $CRON_SECRET` (Vercel sends it automatically). Jobs: `reminders` hourly, `showup-prompts` every 5 min, `trial-expiry` daily, `expire-invites` daily (+ `pending-holds` every 5 min per D-02). Every job idempotent (`reminder_sent`, `showup_prompted_at`, …), short `maxDuration`, batched. **Vercel Pro** plan. Added in Phase 2: `push-receipts` hourly (Expo receipt checks). | ARCHITECTURE §3.9 corrected. |
| D-10 | 2026-12-17 | **Sign-in:** email + password only, email confirmation required. No social login at launch (so Apple Sign-In not required on iOS). | |
| D-11 | 2026-12-17 | **Analytics:** PostHog. **Locales:** all 9 (en, es, fr, ar, pt, hi, zh, ta, pl) on web and mobile; **RTL on web too**. | Web uses logical CSS properties from day one. |
| D-12 | 2026-12-17 | **Pricing:** CAD, flat monthly prices marketed as "$1/day": owner $30/mo + $15/mo per listed staff; **14-day trial**; Stripe Tax on. Remaining PRD §1.6 sub-questions (first invoice proration, card up front) still open — needed before Phase 5. | `TRIAL_DAYS=14`. |
| D-13 | 2026-12-17 | **Data residency:** Canadian region (Supabase `ca-central-1`, Vercel functions `yul1`). Quebec Law 25 in scope. | |
| D-14 | 2026-12-17 | **Public booking verification:** CAPTCHA (Cloudflare Turnstile) **and a one-time code sent by email** (not SMS) before a booking is submitted. | Phase 5 abuse controls; booking schema reserves `verificationToken`. |
| D-15 | 2026-12-25 | **Embeddable widget = loader + iframe.** `/widget.js` (packages/widget, ~5 kB) renders a "Book now" button (dialog) or an inline frame in a Shadow DOM and frames the real `/book/[slug]?embed=1`. Not a second vanilla-JS booking UI. | One booking UI; Turnstile and the email code run on our own domain, so they work on every shop's site without registering hostnames. `/book/*` is the only frameable path (`frame-ancestors *`); everything else `DENY`. Height and Escape travel by `postMessage`, checked against our origin and the frame. |
| D-16 | 2026-12-25 | **Booking extras.** Waitlist: customers join from a fully booked day (same email code as booking); the owner sees a Waitlist list on the web (who, service, team member, dates, preferred time, contact) and marks **Contacted** / **Booked** / **Remove**, getting in touch themselves. No automatic "a time opened" emails yet; mobile list is a Phase 4 item. Reviews: when a visit is marked completed (show-up ✓), the customer gets **one** "How was your visit?" email linking the manage page, where they rate 1–5 stars (+ optional comment), once per booking. Sent only if the customer gave email consent when booking online. | Keeps the waitlist manual and predictable until demand is known; one review email per visit is the least intrusive ask. **Open (lawyer review, PRD §7.3 #13):** whether a review request is a CASL commercial electronic message needing express consent and an unsubscribe link, or fits the transactional exemption tied to a completed service. |
| D-17 | 2026-12-25 | **Marketing site and legal drafts.** Landing `/`, `/pricing` and `/legal/{terms,privacy,cancellation}` in `app/(marketing)`. Trial needs **no credit card** (closes that D-12 sub-question). Pricing page: $30/month business + $15/month per listed team member (CAD, before tax) from `PRICING` in `packages/shared/src/pricing.ts`, with a browser-only team-size calculator. Legal text = the prototype draft **corrected to match the product** (we do email shops' clients; attendance tracking disclosed; unverified claims such as pen-testing, SOC 2 and "compliant with PIPEDA/CASL/GDPR" removed; Law 25, Canadian hosting and the service-provider list added; 30 days' notice for price changes and for closing an account without cause). | Not lawyer-reviewed: every legal page shows a "Draft, pending legal review" banner and sends `noindex` until review. Open for the lawyer: entity name, privacy officer, retention periods (90 days / 2 years, 30 days after a trial), refund wording under Ontario and Quebec consumer law, CASL status of the review email (D-16), analytics consent once PostHog is enabled. |

- D-02 implementation note: a hold that has lapsed but not yet been expired by the 5-minute job still blocks
  its slot for at most ~5 minutes; staff can no longer accept it (`409`).

## Still open
- PRD §1.6 #2–#6: first invoice proration, seat-count rule detail, "listed" = `is_active` (card up front: no, D-17).
- PRD §7.3 #6: late-cancel rule (default: cancel inside `hours_notice` counts as late), deposit rules for flagged clients.
  Implemented default: `cancel_appointment` flags an **accepted** booking cancelled inside `hours_notice` as late;
  owner/staff can pass `lateCancel:false` (shop-initiated cancel) or `true`. Cancelling a pending request is never late.
  Staff portal (implemented default): staff only choose among "selected staff" services; "Any team member"
  services are offered by everyone and shown locked. Owners do not use `/staff` (no own-booking portal for an
  owner who also takes bookings; they decide from `/admin`).
  Settings UI (implemented default): the fee is informational (shown to customers, never charged); deposit fields
  are not editable and are preserved on save until deposit rules are decided.
- Service `buffer_mins` (implemented default): the staff member is busy for duration + buffer, and the stored
  `ends_at` includes the buffer. Confirm, or split into a separate "busy until" if the UI should show the bare duration.
- PRD §7.3 #13: legal entity, lawyer review, security claims in privacy text.
- HANDOFF §7.3 #14: staff see own bookings only (prototype) — assumed and enforced by RLS; confirm.
- Notification routing (implemented default): a new request / customer cancel / expiry notifies the **assigned
  staff member** in-app + push, or the **owner** when that staff member has no account; 12 h escalations go to the
  owner. The owner is not copied on every request. Customer messages are English until the i18n item.
  Rescheduling does not notify the customer yet. Confirm or adjust.
