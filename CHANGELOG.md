# Changelog

All notable changes to this project are documented here (Keep a Changelog style, newest first).

## [Unreleased]
### Added
- Mobile live updates: new requests, decisions and show-up answers appear without a refresh, and lists catch
  up when the app returns to the foreground.
- Mobile push notifications: the app registers for push after sign-in; banners show in the foreground and a
  tap opens Requests (staff, with the show-up question) or the booking (owner). Sign-out stops pushes to the device.
- Mobile join screen: invite links (`<scheme>://join/<token>` or `https://<domain>/join/<token>`) open the app;
  sign in or create an account, then set profile and hours and join. The web serves the universal-link files.
- Mobile owners can preview the staff portal with sample data (Staff → Preview staff portal).
- Owner dashboards (web + mobile) say when online booking is paused because the trial ended or the plan
  lapsed.
- Mobile staff Hours & time off, Services and Profile: set weekly hours, add or remove time off, choose
  the services offered and edit the profile.
- Mobile staff Requests and Appointments: accept or decline requests (with warnings and hold time), see
  booking updates and upcoming bookings, and answer the show-up question.
- Mobile Notifications (from More): in-app notifications, newest first, with unread marked; tapping one
  about a booking opens it.
- Mobile Waitlist (owner, from More): open and closed entries; mark contacted or booked, remove with two
  taps, or restore.
- Mobile Settings (owner, from More): business profile, opening hours and slot length, special days,
  cancellation policy and SMS status, each saved on its own.
- Mobile Staff (owner, from More): team list, add and edit members, invite (share the link or open it in the
  email app), resend or revoke invites, and remove access with two taps.
- Mobile Services (owner, from More): add, edit, remove (two taps) and restore services, and choose who
  offers each one.
- Mobile Clients: search, reliability badge, tags and blocked status; client detail with contact, figures,
  tags, online-booking block, team notes and recent bookings.
- Mobile Calendar: the week grid with staff-coloured chips (dashed = awaiting approval), closed hours shaded,
  previous / next week, and a tap on a chip opens the booking.
- Mobile New booking and Edit booking: pick or add the client, service, team member, day and one of the free
  times; a time taken meanwhile shows on the time field and the times reload.
- Mobile booking details: tap a client on Appointments for contact, reliability and notes, then accept or
  decline with a message, record or correct show-up, or cancel (reason, late cancel).
- Mobile owner Dashboard (today's figures, Today / Upcoming / Pending) and Appointments (status tabs, Load more,
  accept / decline with the web's "Waiting for … / Decide myself" routing). The booking rules moved to
  `packages/shared` so web and mobile use the same code.
- Mobile: the last loaded data stays on the phone for a day, so screens open with a weak connection; it is
  wiped at sign-out. Taps that change data fail with an error when offline instead of being sent later.
- Mobile: role-based tabs. Owners get Dashboard, Calendar, Appointments, Clients and More; staff get the web
  portal's five sections. Language and sign out moved to More / Profile.
- PostHog milestone events sent from the server only, no cookies (D-21): signup, first service, first
  staff invite, invite accepted, first booking, no-show marked. Trial-to-paid follows with Stripe billing.
- Waitlist offers (D-20): a freed time is emailed to everyone waiting for it (at most once a day each), the
  link opens the booking page on that service and day, the first to book gets it, and booking marks the
  entry Booked. Email in all nine languages.
### Fixed (audit)
- Moving a booking now tells the customer the new time (email, and SMS where enabled); a newly assigned staff
  member gets it in their inbox. Each later move sends again; a repeated request does not.
- Email codes belong to one business: asking for a code at another shop no longer cancels an open one, and a
  code only works where it was requested (`/public/verify/check` now takes `businessSlug`).
- One helper reads the caller's IP for rate limiting and the CAPTCHA check.
- "your inbox" and the example booking address are translated.
### Fixed
- The calendar grid's horizontal scroll area is keyboard-focusable (it had no focusable content on an empty week).
- Flaky integration test "an expired hold emails the customer": it now waits for the booking's background
  notification, whose FK lock made the expiry job's `SKIP LOCKED` pass over the hold.

### Added
- Languages, stage 3 (D-19): the mobile app speaks all nine languages. It follows the device language or the
  choice in its language menu (sign-in, sign-up, home), keeps the account's language across devices and sets it at
  sign-up, shows form errors translated, and switches to right-to-left for Arabic on the next launch.
- Languages, stage 2 (D-19): Spanish, Portuguese (Brazil), Polish, Arabic (right-to-left), Hindi, Tamil and Chinese
  (Simplified) join English and French on the web app, booking pages, marketing site, every message we send and
  Supabase's sign-up, reset and email-change emails. All drafts pending native-speaker review. Polish and Arabic use
  their full plural forms. On an Arabic page, English text a business typed (names, descriptions, policy) keeps its
  punctuation in place.
- Pages no longer download every translation: the server hands each page its own language's copy (about 100 KB
  gzipped less JavaScript per page than with English and French).
- Arabic owner screens: English service, category and client names keep their punctuation in place. Pages no
  longer carry the full legal documents in their HTML (about 5 KB gzipped less per page load).
- Languages, stage 1 (D-19): the web app, booking pages, marketing site and every message we send now work in
  English and French (draft, pending native review). The language follows the browser until someone picks one in
  the new language menu; the choice is kept in this browser and on the account. Customers get their codes,
  confirmations and reminders in the language they booked in (new `customers.locale` column); staff and owners get
  alerts in their own language; Supabase sign-up, reset and email-change emails follow the account. Counts use
  proper plural forms and dates, times and prices follow the language (e.g. "45,00 $", "9 h 00"). Legal pages stay
  in English for now, with a note. Validation messages from the shared schemas are translated too.
- Phase 3 gate checks: an end-to-end journey test (owner signs up and runs the setup wizard → invites a barber who
  joins → client books online → barber accepts → two no-shows → the next request shows "2 no-shows" to the barber
  and the owner) and Lighthouse on `/book` (performance and accessibility ≥ 90, mobile and desktop presets) as a
  Playwright project that runs after the e2e suite. New dev dependency `lighthouse` (gate scores).
- Accessibility pass (D-18): every web screen and dialog passes an automated WCAG 2.2 AA scan (axe) in light and dark
  at desktop and 400 px. Text colours adjusted for contrast (muted hints, status colours, new `gold-text`,
  `on-rose`, `on-success` tokens); reduced motion turns off all transitions; legal contents links and the Try again
  button are larger targets; "Remove access for {name}" matches its visible label. Every failed load offers Try
  again, which reloads all failed parts of the screen. New dev dependency `@axe-core/playwright` (WCAG rules in e2e).
- Live updates on the web: the admin and staff screens subscribe to booking changes (Supabase Realtime, RLS
  applies; owners hear the business, staff their own bookings) and refresh booking lists, calendar, staff portal,
  client reliability and analytics without a reload. Shared `appointmentsSubscription` / `appointmentChangeKeys`
  for mobile.
- Marketing site (D-17): landing page, `/pricing` ($30/month per business + $15/month per team member, CAD before
  tax; team-size calculator; FAQ) and draft legal pages `/legal/terms`, `/legal/privacy`, `/legal/cancellation`
  (corrected from the prototype, "pending legal review" banner, `noindex`). Prices live in `PRICING`
  (`packages/shared/src/pricing.ts`). Sign-up now links the Terms and Privacy Policy; booking pages link the
  Privacy Policy. 14-day trial with no credit card.
- Booking extras (D-16): a fully booked day on `/book/[slug]` offers **Join the waitlist** (email code as for
  booking; a code checked earlier in the visit is reused). Owners get **Waitlist** in the admin menu
  (`GET /waitlist`, `PATCH /waitlist/:id`): who, service, dates, preferred time, email/phone links, and Contacted /
  Booked / Remove (two taps). A visit marked completed sends one "How was your visit?" email (email consent only),
  and the manage page shows a 1–5 star rating (radio group) + comment. Migration `waitlist_rejoin`: joining again
  for the same day updates the entry's end date and preferred time. pgTAP `160-waitlist`.
- Embeddable booking widget (`packages/widget` → `/widget.js`, ~5 kB): a "Book now" button that opens the booking
  page in a dialog, or `data-mode="inline"` to show it in the page, sized to its content (D-15: loader + iframe).
  Snippet with Copy on the setup "Share" step; demo at `/widget-demo.html`. Only `/book/*` may be framed
  (`frame-ancestors *`); every other page now also sends `frame-ancestors 'none'`.
- Web public booking page (`/book/[slug]`): service → team member or anyone → day and free times → details →
  emailed 6-digit code (Cloudflare Turnstile when `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is set) → request sent; a time
  taken meanwhile sends the visitor back with fresh times. Manage page (`/book/[slug]/manage/[id]#token`): status and
  cancel. Shared `bookingDetailsFormSchema`, `bookingCodeFormSchema`, `toPublicBooking`; public query keys.
- Web join flow (`/join/[token]`): checks the invite, then sign up (email prefilled, confirmation returns to the
  join screen) or sign in, then profile + weekly hours → `invites.accept` → staff portal with "Welcome aboard ✓".
  Shared `joinFormSchema`, `toAcceptInvite`, `DEFAULT_JOIN_WEEKDAYS`; portal weekday rows extracted to
  `WeekdayHoursFields` for reuse.
- Web staff portal (`/staff`): Requests with reliability badge, availability warnings, ✓ Accept / ✕ Decline and
  "Booking updates"; my appointments; weekly hours and time off; services I offer; profile with photo; show-up
  card (✓ / ✕). Staff are routed there from `/admin`. Owner "👁 Preview staff portal" (`/admin/staff/preview`)
  renders the same screens with sample data and saves nothing. Shared `myProfileFormSchema`,
  `timeOffFormSchema` and mappers; query keys for the portal.
- Web settings (`/admin/settings`, owner): business profile with logo upload (resized to ≤512 px PNG in the
  browser) and time zone; weekly hours and slot length; special days (closed or custom hours, note; past ones
  marked; 60-day cap); cancellation policy (notice hours, stated fee, text; deposit kept as stored); SMS status.
  Shared `businessProfileFormSchema`, `specialDayFormSchema`, `policyFormSchema` and mappers; query keys
  `specialDays`, `cancellationPolicy`.
- Web services page (`/admin/services`): icon, name, category, duration, clean-up time, price and who can do it
  ("Any team member" or picked members); add/edit modal; two-tap Remove (deactivates) with a "Removed services"
  list and Restore. Shared `serviceFormSchema` + `toServiceInput`; two-tap button and textarea field are now
  shared UI components.
- Web staff page (`/admin/staff`): team with photo or initials in their colour, hours summary and login status;
  "Add without login"; Edit (photo resized to a 256 px JPEG in the browser, name, role, email, phone, about,
  calendar colour); "✉️ Invite Staff" with the link to copy or open in the email app; pending invites with
  "Send new link" and Revoke; two-tap "Remove access"; former members listed. New owner
  `POST /staff/:id/photo-upload` and shared `staffFormSchema` + `toStaffUpdate`.
- Web clients (`/admin/clients`): search by name, email or phone with "Load more", reliability badge
  ("⚠ 2 no-shows · 1 late cancel"), tags and blocked flag, CSV download (owner); client page with contact,
  reliability figures, recent bookings, team notes, tags and blocking from online booking (owner).
- Web week calendar (`/admin/calendar`): rows per slot over the widest open window (stretched for bookings
  outside hours), a column per open day including Sunday or special days, staff-name chips in staff colours
  (two staff in one slot together), dashed pending, shaded closed, "↳ Name" continuation, week navigation, a
  mini month calendar (days with bookings marked) and chips that open the booking drawer. New
  `GET /calendar/month` for per-day counts.
- New / Edit booking modal (web): find an existing client or add a new one, service, team member (only those
  offering it), date and a free time from the availability engine ("· right after a booking" labelled; closed
  day, day off and no-free-times messages). Taken / closed / off / outside-hours answers from the server land
  on the time field and the times reload. Edit from the booking drawer; the booking's own time stays offered.
  New `GET /availability` (members) and shared `bookingFormSchema` + `toCreateAppointment` /
  `toUpdateAppointment` for web and mobile.
- Web Appointments screen (`/admin/appointments`): Pending / Confirmed / Done / Declined / Cancelled / Expired
  tabs with "Load more", the ≥ 2 no-show risk badge, pending routing ("⏳ Waiting for <Name>" + "Decide myself"
  when the staff member has a login, ✓ Accept / ✕ Decline otherwise, escalation and lapsed-hold notes), and a
  booking details drawer (client contact and history, notes, hold, show-up answer or correction, cancel with
  reason). `GET /appointments` takes `order=desc` for newest-first history.
- Owner dashboard: today's revenue and appointments, 30-day no-show rate and rating (count-up, reduced-motion
  aware), and Today / Upcoming / Pending lists with staff colour chips, status pills and the ≥ 2 no-show risk
  badge, all in the business time zone. Shared `addDaysIso` / `localDayRange` date helpers.
- Web onboarding wizard (`/admin/setup`): opening hours + slot length, services, team (listed members or email
  invite with a copyable link), booking link + QR code (on screen and as a printable SVG). New businesses start
  there; the dashboard shows "Finish setting up" until the shop has a service and a team member.
- Web admin shell: dark sidebar with main navigation, top bar (business, sign out), off-canvas drawer at ≤ 680 px
  (native modal dialog: focus trap, Esc, focus return), System/Light/Dark theme applied before first paint,
  skip link, logical properties so it mirrors under `dir="rtl"`.
- Phase 2 gate smoke test (Playwright, HTTP only): public booking with the emailed code → staff accepts →
  show-up cron → no-show recorded → owner sees the client's reliability, plus the customer's emails.
- Local dev email: with no Resend key and `MAILPIT_URL` set (never in production), app emails go to the Supabase
  stack's Mailpit.
- Typed API client: one `ENDPOINTS` registry in `packages/shared` (every `/api/v1` route with its Zod schemas)
  drives `api.call(name, { params, query, body })` on web and mobile and an OpenAPI 3.1 document at
  `GET /api/v1/openapi.json`; a unit test fails if any route and its registry entry disagree.
- Rate limiting (per IP, Upstash or in-memory): public 30/min, auth-adjacent 10/min, email codes 5/min, with
  `429` + `Retry-After`; request bodies streamed with a hard size cap (16 KB public, 64 KB otherwise), long public
  URLs refused.
- Cron routes (`GET /api/cron/*`, `CRON_SECRET` bearer): pending-holds, show-up prompts, 24 h reminders,
  trial expiry (owner told), invite expiry, push receipts; claimed in SQL so reruns never double-send.
  Schedules in `apps/web/vercel.json`.
- Notifications service: branded HTML + text emails to customers (request received, confirmed, declined,
  cancelled, expired, reminder), in-app rows + Expo push to the assigned staff member (owner if no account;
  escalations to the owner), opt-in SMS gate, once-per-event dedupe, push receipt checks with dead-token pruning.
  API: notifications list / mark read, device register / unregister.
- Concurrency tests (parallel public/owner bookings, idempotent retries, reschedules, decisions). Fixes found:
  per-staff advisory lock so racing writes get `SLOT_TAKEN` instead of a deadlock 500; parallel retries with
  one Idempotency-Key now replay instead of returning `SLOT_TAKEN`; deadlock/serialization errors map to 409.
- Public booking API (write side): email one-time codes with Turnstile (D-14), verified pending bookings with
  Idempotency-Key replay, manage link (view / cancel, late-cancel rule), waitlist and reviews. Writes run through
  `service_role`-only SECURITY DEFINER functions; codes and link tokens are stored as HMAC hashes.
- Public booking page API (read side): business page and availability (anonymous, CORS-enabled, through two
  allowlisted SECURITY DEFINER read functions; slots computed with `packages/availability`).
- API: week calendar (business-local days, hours incl. special days, staff see their own) and owner analytics
  summary (SQL aggregate: status counts, revenue, no-show rate, busiest slots, per-staff). Appointments now
  snapshot the service price.
- API: clients — searchable list, detail (notes, history, reliability, tags), notes, tags, block/unblock and
  CSV exports of clients and appointments (formula-injection safe). Staff can only note clients they served.
- Pending holds (D-02): `escalate_pending_holds` / `expire_pending_holds` RPCs and the `runPendingHolds` job
  (batched, idempotent); `pnpm db:types` no longer truncates the types file when the local stack is down.
- API: appointments — list (cursor), detail, owner booking, reschedule/reassign, decision, cancel (late-cancel
  default from the policy), show-up, pending/mine (with availability warnings), showup-due. All writes go through
  state-machine RPCs; availability validated with `packages/availability` in the business time zone.
- API: staff invites — create (hashed token, 14-day TTL, emailed + copyable link), list, resend (rotates the
  link), revoke, public lookup and atomic accept (`accept_staff_invite`); `expire_staff_invites()` for the daily cron.
- API: staff directory and self-service (`/staff`, `/staff/me`: profile, hours, time off, services), photo and logo
  uploads to Supabase Storage with per-business folders.
- API: business profile, hours, special days, cancellation policy and services endpoints; API integration tests
  run the real route handlers against local Supabase (`pnpm --filter web test:int`).
- Zod request/response schemas for every API endpoint (`packages/shared/src/schemas`) and row↔DTO mappers for
  all tables (`packages/db`); generated Supabase types committed, CI fails on drift.
- Local demo seed "Mike's Luxury" (owner + 3 staff logins, services, hours, special days, bookings incl. a
  repeat no-show client); the pgTAP suite now runs against the seeded database.
- Phase 2: triggers keep client reliability (per business, by customer id) and business rating in sync.
- Phase 1: docs converted to Markdown, decisions log (`docs/DECISIONS.md`), legacy prototype and v1 backend moved
  under `legacy/` as read-only reference.
- Phase 1: pnpm/Turborepo monorepo (Node 24, TS 6 strict, ESLint 10, Prettier, Husky + commitlint).
- `packages/shared` (brand config, error codes + `ApiError`, Zod env/auth schemas, copy, query keys, shared fetch
  API client, Sentry PII scrubbing), `packages/availability` (free-time engine + property tests),
  `packages/ui-tokens` (light/dark tokens, CSS + RN themes, AA contrast test), `packages/db` (types + mappers).
- Baseline Supabase migration: all tables with RLS + column grants, double-booking `EXCLUDE` constraint, pending
  holds (D-02), `register_business` / `my_memberships` RPCs; 56 pgTAP tests (owner / staff / anon / cross-tenant).
- Web (Next.js 16): `withApi` wrapper, `GET /api/v1/me`, `POST /api/v1/auth/register-business`, email sign-up /
  sign-in / reset / confirm, onboarding, empty dashboard, session proxy, security headers, Sentry (no-op without DSN).
- Mobile (Expo SDK 58): Supabase session in chunked SecureStore, sign-up / sign-in / reset, onboarding, dashboard.
- Supabase auth email templates with token-hash links; GitHub Actions CI (checks, mobile bundle, pgTAP, web e2e).
- Playwright e2e for the Phase 1 web flow (sign-up → email confirm → onboarding → dashboard; password reset).
