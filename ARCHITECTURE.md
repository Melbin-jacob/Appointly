# ARCHITECTURE.md

One backend = Next.js route handlers (`apps/web/app/api/v1`, cron under `apps/web/app/api/cron`) + Supabase. Mobile
and web call the same REST API for business logic and Supabase directly (RLS-protected) for simple reads and
Realtime. Decisions referenced as D-xx live in `docs/DECISIONS.md`.

## 1. System diagram

```mermaid
flowchart LR
  subgraph Clients
    W[Web: Next.js\nmarketing · /book · /admin · /staff]
    M[Mobile: Expo\nowner + staff]
    WG[Embeddable widget\nloader + iframe]
  end
  subgraph Vercel
    API[Route handlers /api/v1\nwithApi + Zod]
    CRON[Vercel Cron\nGET /api/cron/*]
  end
  subgraph Supabase
    AUTH[Auth JWT]
    DB[(Postgres + RLS\nEXCLUDE no_double_booking)]
    ST[Storage\nlogos · staff photos]
    RT[Realtime]
  end
  STR[Stripe]
  RES[Resend email]
  TW[Twilio SMS opt-in]
  EXP[Expo Push / FCM / APNs]
  SEN[Sentry]
  PH[PostHog]

  W -->|REST + Supabase JS| API
  M -->|REST + Supabase JS| API
  WG -->|public REST| API
  W & M -->|session| AUTH
  W & M -->|reads / realtime, RLS| DB
  W & M --> RT
  API -->|user JWT or secret key| DB
  API --> ST
  API --> RES
  API --> TW
  API --> EXP
  STR -->|webhook| API
  API -->|checkout/portal| STR
  CRON -->|Bearer CRON_SECRET| API
  W & M & API --> SEN
  API -->|milestone events| PH
```

### Key flows
```
Booking:  Customer → GET availability → (Turnstile + email OTP, D-14) → POST /public/bookings (status=pending, staff_id)
          → DB insert (validated by availability pkg; EXCLUDE guards pending+accepted+completed → SLOT_TAKEN)
          → hold_expires_at = min(now+24h, starts_at)  (D-02)
          → email customer + push/email staff
Decision: Staff → POST /appointments/:id/decision {accepted}
          → UPDATE status accepted|declined
          → Realtime → admin UI; email/SMS customer; notification row
Hold:     Cron pending-holds (server/jobs/pending-holds.ts, secret key): escalate_pending_holds() stamps
          escalated_at after 12h unanswered → notify owner; expire_pending_holds() sets status expired past
          hold_expires_at (slot freed) → email customer. Batched, skip-locked, idempotent
Notify:   server/notify (secret key) after the response (`after()`), once per event (`notification_events`):
          customer email (+ SMS if business add-on + consent + E.164), staff/owner `notifications` row + Expo
          push. Push tickets stored → cron checks receipts, prunes DeviceNotRegistered tokens.
Mobile:   usePush (signed-in layout) → permission → Expo token → POST /devices; sign-out DELETEs it first.
          A push refetches queries; a tap routes by role (lib/push-target.ts: staff → /staff, owner → booking).
          Review request (D-16): a show-up answer that leaves the visit completed → one email linking the
          manage page (star rating), only with email consent (online booking) and no review yet
Show-up:  Client prompt at start+5m (app open) · Cron showup-prompts pushes when app closed (showup_prompted_at)
          → POST /appointments/:id/show-up → status completed|no_show → client_reliability updated (trigger)
Invite:   Owner POST /invites → Resend email → /join/[token] → Supabase signup/login
          → POST /invites/accept (secret key, validates hash+expiry) → staff.user_id linked
```

## 2. Conventions
- Base: `/api/v1`. JSON camelCase. Auth: `Authorization: Bearer <supabase access token>` (web may use cookie
  session). Tokens verified via `supabase.auth.getClaims()` (asymmetric signing keys, D-05).
- Roles: `public`, `staff`, `owner`, `platform_admin`. A user may hold memberships in several businesses (D-01).
  The active tenant comes from header `X-Business-Id`, verified against the caller's memberships; if absent and the
  user has exactly one membership, that one is used. Never from the request body.
- `platform_admin` = listed in `PLATFORM_ADMIN_EMAILS` **and** `email_confirmed_at` set.
- Errors: `{ "error": { "code": "SLOT_TAKEN", "message": "…", "details": {} } }`; statuses 400 validation, 401, 403,
  404, 409 conflict, 422 business-rule, 429, 5xx. Every response carries `X-Request-Id`.
- Pagination: `?limit=50&cursor=<id>` → `{ items, nextCursor }`. Dates ISO-8601 UTC; calendar dates `YYYY-MM-DD`;
  times of day as minutes-from-midnight ints in business tz. Weekday 0 = Monday … 6 = Sunday.
- Idempotency: `Idempotency-Key` header on `POST /public/bookings` and billing mutations.
- Rate limits (`server/rate-limit.ts`, fixed window per IP, checked in `withApi` before auth and body parsing;
  Upstash Redis REST in staging/prod, in-memory in local dev): public endpoints 30/min/IP; auth-adjacent
  (`/public/verify/check`, `/invites/lookup`, `/invites/accept`, `/auth/register-business`) 10/min/IP;
  `/public/verify/start` 5/min/IP (plus 5 codes per email per business per hour in SQL). Over the limit:
  `429 RATE_LIMITED` with `Retry-After`. Keys hold a hash of the IP, never the IP. Upstash unreachable → allowed and
  logged (fail open); production without Upstash logs an error (limits are then per instance).
- Analytics (D-21): `server/analytics.ts` `track()` sends PostHog events from the server after the response;
  no browser script or cookies. Distinct id = business id, `$process_person_profile: false`. `signup`,
  `first_service`, `first_staff_invite`, `first_booking` (`source: online|shop`) and `trial_to_paid` once per
  business (claimed in `notification_events`); `invite_accepted`, `no_show_marked` every time. Off without
  `NEXT_PUBLIC_POSTHOG_KEY`.
- Input limits: JSON bodies 64 KB (16 KB on public routes), read as a stream and cut off at the limit (`413`);
  public URLs ≤ 2048 chars.
- CORS: `/api/v1/public/*` allows any origin (third-party clients, no cookies; the widget itself frames `/book`). Everything else: same-origin + mobile
  (bearer token, no cookies).
- Manage tokens (customer booking links) are sent in the request body or path, never logged; stored hashed;
  `Referrer-Policy: no-referrer` on manage pages.

## 3. API spec

The machine-readable contract is the `ENDPOINTS` registry in `packages/shared/src/endpoints.ts` (method, path,
auth, roles, and the same Zod schemas each route's `withApi` uses). From it:
- **Typed client**: `api.call('appointments.list', { query, businessId })` (`createApiClient` in
  `packages/shared/src/api-client.ts`, used by web and mobile). Path params, query, body and result types come from
  the registry; responses are parsed with the endpoint's schema; 204 → `null`, CSV → text.
- **OpenAPI 3.1**: `GET /api/v1/openapi.json` (`buildOpenApi`, via `z.toJSONSchema`: request schemas as accepted
  input, responses as produced output).
- **Drift test** (`apps/web/src/server/endpoints-drift.test.ts`): `withApi` attaches its options to each handler as
  `meta`; every route file must match its registry entry (method, path, auth, roles, status, schemas) and every
  entry must have a route. A new route therefore needs a registry entry in the same change.

Legend — **Auth**: P public · S staff · O owner · S/O either · A platform admin · C cron secret · W webhook signature.

### 3.1 Public (customer booking / widget)
Visitors have no table grants. Reads go through `public_business` / `public_availability_inputs` (SECURITY
DEFINER, the only functions `anon` may execute — enforced by pgTAP 001): public fields only, busy time ranges
without client data. Free slots are computed in `server/public-availability.ts` with `packages/availability`.
All `/public/*` routes send `Access-Control-Allow-Origin: *` (no credentials) and answer `OPTIONS`.

Public **writes** (verify, booking, manage link, waitlist, review) go through `server/public-booking.ts` with the
secret key, calling SECURITY DEFINER functions only `service_role` may execute (`start_email_verification`,
`check_email_verification`, `public_create_booking`, `public_booking_view`, `public_cancel_booking`,
`public_join_waitlist`, `public_submit_review`). Each call is gated first: Turnstile on code requests (skipped
without `TURNSTILE_SECRET_KEY` outside production, `503` in production), a signed verification token bound to one
email + business (30 min), and the slot re-validated with `packages/availability` (EXCLUDE settles races).
Codes and link tokens reach the DB only as HMAC hashes (`INVITE_TOKEN_PEPPER`, domain-separated). The manage token
is derived from the booking id, so an idempotent replay returns the same link. Codes: 10 min, 5 tries, 5 per email
per business per hour (`RATE_LIMITED`).

| Method & path | Auth | Request | Response |
|---|---|---|---|
| GET `/public/businesses/:slug` | P | — | `{ business:{id,name,slug,logoUrl,address,phone,timezone,slotMinutes,description,googleMapsLink,showPricingTab,pricingInfo,rating:{average,count},acceptingBookings}, services:[{id,name,description,durationMins,price,currency,category,icon}], staff:[{id,displayName,role,bio,photoUrl,serviceIds}], hours:{weekdays:[7],specialDays:[next 120 days]}, policy:{hoursNotice,feeType,feeAmount,policyText} }` · `404 BUSINESS_NOT_FOUND` (unknown or inactive). `acceptingBookings` = active/past-due subscription or live trial |
| GET `/public/businesses/:slug/availability?serviceId&staffId?&date` | P | query (`date` = business-local) | `{ date, status:'ok'\|'closed'\|'staff_off', note, slots:[{start:ISO, staffId, afterBooking:boolean}] }` (staffId omitted = any eligible staff, merged one per start, least-busy first; past starts dropped; blocked time = duration + buffer) |
| POST `/public/verify/start` | P + Turnstile | `{ businessSlug, email, turnstileToken }` | `204` (emails a 6-digit code, 10-min TTL) |
| POST `/public/verify/check` | P | `{ businessSlug, email, code }` (codes belong to one business) | `{ verificationToken }` (30 min, this email + business) · `422 VERIFICATION_REQUIRED` (wrong/expired/used code) |
| POST `/public/bookings` | P + Idempotency-Key | `{ businessSlug, serviceId, staffId, start:ISO, customer:{name,phone,email}, note?, consent:{email:true, sms?:bool}, verificationToken }` | `201 { appointmentId, status:'pending', manageToken }` · errors `SLOT_TAKEN`, `SHOP_CLOSED`, `STAFF_OFF`, `OUTSIDE_HOURS`, `CLIENT_BLOCKED`, `SUBSCRIPTION_INACTIVE`, `VERIFICATION_REQUIRED`, `IDEMPOTENCY_CONFLICT` (same key, different request). Existing customer (same email) is reused; consent timestamps set |
| POST `/public/bookings/:id/view` | P(token) | `{ token }` | `{ id, status, start, end, businessName, businessSlug, timezone, serviceName, staffName, canCancel, canReview }` · `404` wrong token |
| POST `/public/bookings/:id/cancel` | P(token) | `{ token, reason? }` | `{ status:'cancelled', lateCancel:boolean }` (late if accepted and inside `hoursNotice`; repeat = no-op) · `409` started/settled |
| POST `/public/waitlist` | P | `{ businessSlug, serviceId, staffId?, dateFrom, dateTo?, preferredTime?, customer, verificationToken }` | `201 { id }` (same service, team member and first day again → same entry, with the latest `dateTo` / `preferredTime`; ≤5 waiting per client) |
| POST `/public/reviews` | P(token) | `{ appointmentId, token, rating:1-5, comment? }` | `201 { id }` · `409` not completed / already reviewed |

### 3.2 Auth & onboarding
Sign-up/sign-in/reset use the Supabase Auth SDK directly (email + password, confirmation required, D-10).
Server additions:

| Method & path | Auth | Request | Response |
|---|---|---|---|
| POST `/auth/register-business` | authed user, email confirmed | `{ businessName, username, address, phone?, timezone }` | `201 { business }` (creates business, owner membership, default hours Mon–Sat 9–18 Sun closed, slot 30, `trialing`, `trial_ends_at = now()+TRIAL_DAYS`) · `409 USERNAME_TAKEN` |
| GET `/me` | any authed | — | `{ userId, email, isPlatformAdmin, memberships:[{ businessId, businessName, slug, role:'owner'\|'staff', staffId? }], activeBusiness?: { …, subscriptionStatus, trialEndsAt } }` |

### 3.3 Business, hours, services
| Method & path | Auth | Request | Response |
|---|---|---|---|
| GET/PATCH `/business` | O (GET: S too) | patch: name, address, phone, description, googleMapsLink, showPricingTab, pricingInfo | `{ business }` |
| POST `/business/logo-upload` | O | `{ contentType: image/jpeg\|png\|webp, size ≤ 2MB }` | `{ uploadUrl, token, publicUrl }` (Supabase signed upload URL; client calls `uploadToSignedUrl`) |
| GET/PUT `/business/hours` | O (GET S/O) | `{ slotMinutes:15\|30\|45\|60, weekdays:[{weekday:0-6,isOpen,openMin,closeMin}] }` | same; validates open<close, 0–1440 |
| GET/POST `/business/special-days`, DELETE `/business/special-days/:day` | O (GET S/O) | `{ day, isClosed, openMin?, closeMin?, note? }` (max 60) | `{ items }` |
| GET/POST `/services`, PATCH/DELETE `/services/:id` | O (GET S/O; staff see active only; DELETE deactivates) | `{ name, description?, durationMins, price, currency, category?, icon?, staffMode:'any'\|'selected', staffIds? }` | `{ service }` |
| GET/PUT `/business/cancellation-policy` | O (GET S/O) | `{ hoursNotice, feeType, feeAmount?, depositRequired, depositAmount?, depositType, policyText? }` | `{ policy }` |

### 3.4 Staff & invites
| Method & path | Auth | Request | Response |
|---|---|---|---|
| GET `/staff` | S/O | — | `{ items:[{id,displayName,role,photoUrl,color,hasLogin,schedule,serviceIds,…}] }` (owner: incl. removed; staff: active only, colleagues' email/phone hidden) |
| POST `/staff` | O | `{ displayName, role?, color? }` (staff without login; default week = business hours) | `201 { staff }` |
| PATCH `/staff/:id` | O | any profile field, `permissionLevel` | `{ staff }` |
| DELETE `/staff/:id` | O | — | `204` (deactivate; unlink login; keeps history) |
| GET/PATCH `/staff/me` | S | `{ displayName, role, bio, photoUrl, email, phone }` (not permission/business/user ids) | `{ staff }` |
| POST `/staff/me/photo-upload` | S | `{ contentType, size≤2MB }` | `{ uploadUrl, token, publicUrl }` |
| POST `/staff/:id/photo-upload` | O | same (path `staff-photos/<business>/<staff>/…`; 404 for another business's staff) | same |
| GET/PUT `/staff/me/hours` | S (O via `/staff/:id/hours`; GET any member) | `{ weekdays:[{weekday,isWorking,startMin,endMin}] }` | same |
| GET/POST `/staff/me/time-off`, DELETE `/staff/me/time-off/:id` | S (O via `/staff/:id/time-off`) | `{ fromDay, toDay, reason? }` | `{ items }` / `{ item }` |
| PUT `/staff/me/services` | S | `{ serviceIds:[uuid] }` | `{ serviceIds }` |
| POST `/invites` | O | `{ name, email, role? }` | `201 { id, expiresAt, link }` (emails invite via Resend; link also returned for **Copy**). Token = 32 random bytes; only `HMAC-SHA256(token, INVITE_TOKEN_PEPPER)` is stored; TTL `INVITE_TTL_DAYS` |
| GET `/invites` | O | — | `{ items:[{id,name,email,role,status,expiresAt,createdAt}] }` (pending first) |
| POST `/invites/:id/resend` | O | — | `{ id, expiresAt, link }` — issues a **new** token + expiry (the old link stops working; hashes can't be re-sent) and emails it. Pending/expired only, else `409` |
| DELETE `/invites/:id` | O | — | `204` (revoke; pending/expired only, else `409`) |
| POST `/invites/lookup` | P | `{ token }` | `{ name, email, role, businessName }` or `404 INVITE_NOT_FOUND` / `410 INVITE_EXPIRED` |
| POST `/invites/accept` | authed user | `{ token, profile:{displayName,role?,photoUrl?}, hours:[7 × {weekday,isWorking,startMin,endMin}] }` (staff email = the signed-in account's email) | `201 { staff }` — secret-key RPC `accept_staff_invite` in one txn: lock invite, validate status/expiry, refuse owner/existing staff (`409`), create linked staff row + hours + unused calendar colour, mark accepted. Same user retrying gets the same staff row; anyone else `404` |

### 3.5 Appointments
All writes go through state-machine RPCs (signed-in users have no direct INSERT/UPDATE on `appointments`).
Time, staff and service changes are validated with `packages/availability` in `server/booking-rules.ts` (business
time zone; blocked time = service duration + buffer); the `EXCLUDE` constraint settles races (`409 SLOT_TAKEN`).
Callers who are neither the owner nor the assigned staff member get `404`.

| Method & path | Auth | Request | Response |
|---|---|---|---|
| GET `/appointments?status&staffId&from&to&order&limit&cursor` | S (own) / O (all) | query (`status` repeatable; `order=asc` default or `desc`, newest first; the cursor continues in the same order) | `{ items:[Appointment], nextCursor }` ordered by start (includes `client:{id,name,phone,email,reliability:{total,noShows,lateCancels,noShowRate,lastVisit,badge}}`) |
| GET `/appointments/:id` | S own / O | — | `{ appointment }` |
| GET `/availability?serviceId&staffId?&date&ignoreId?` | S (own column) / O | query (`date` = business-local) | Same shape as the public availability response, for the caller's business (no dependency on online booking being open). `ignoreId` = the booking being edited: its own time counts as free. Staff asking for another member → `403` |
| GET `/appointments/pending/mine` | S | — | `{ items }`: requests addressed to caller, oldest hold first, each with `availabilityWarning` = `SHOP_CLOSED`/`STAFF_OFF`/`OUTSIDE_HOURS`/`SLOT_TAKEN`/`VALIDATION` or `null` |
| POST `/appointments` | O | `{ customerId? or customer:{name,phone?,email?}, staffId, serviceId, start, status:'pending'\|'accepted' (default accepted), note? }` | `201 { appointment }`; new client re-used if the email is known; `422 SHOP_CLOSED/STAFF_OFF/OUTSIDE_HOURS`, `409 SLOT_TAKEN`, `400` past/inactive staff or service |
| PATCH `/appointments/:id` | O (S own pending, no reassign) | `{ start?, staffId?, serviceId?, note? }` | `{ appointment }` re-validated; pending hold recomputed (D-02); `409` if not pending/accepted. A new time emails (+ texts) the customer (`rescheduled`); a new staff member gets it in their inbox (`reassigned`) |
| POST `/appointments/:id/decision` | S assigned / O | `{ accepted:boolean, note? }` | `{ appointment }` (`decisionNote`); repeat = no-op; flip or lapsed hold = `409`. Notifications: Phase 2 notifications item |
| POST `/appointments/:id/cancel` | S assigned / O | `{ reason?, lateCancel? }` | `{ appointment }`; before start only; `lateCancel` defaults to accepted-and-inside-`hours_notice` (DECISIONS) |
| GET `/appointments/showup-due` | S | — | `{ items:[{id,clientName,startsAt}] }` (accepted, start+5m passed, unanswered, own, last 14 days) |
| POST `/appointments/:id/show-up` | S assigned (O may correct) | `{ showed:boolean }` | `{ appointment, reliability }`; only after `starts_at+5min` (`409` before); staff repeat = no-op, change = `409` |

Appointment status: `pending | accepted | declined | cancelled | expired | completed | no_show`.

### 3.6 Clients
Staff see only clients they have served (RLS); `isBlocked` / `blockedReason` are owner-only (staff get `false` / `null`).

| Method & path | Auth | Request | Response |
|---|---|---|---|
| GET `/clients?q&limit&cursor` | O (S: own clients) | `q` matches name, email or phone (case-insensitive, literal) | `{ items:[{id,name,phone,email,tags,isBlocked,reliability:{total,noShows,lateCancels,noShowRate,lastVisit,badge}}], nextCursor }` ordered by name |
| GET `/clients/:id` | S/O | — | `{ client }`: list fields + `notes` (newest 50), `recent` (latest 20 visible appointments), `blockedReason` |
| POST `/clients/:id/notes` | O, S who served the client | `{ note }` | `201 { note:{id,note,createdAt,createdBy} }` (always written as the caller) |
| PUT `/clients/:id/tags` | O | `{ tags:[] }` (≤20, trimmed, de-duplicated) | `{ tags }` (`set_client_tags` RPC) |
| POST/DELETE `/clients/:id/block` | O | `{ reason? }` | `204` (re-blocking updates the reason) |
| GET `/export/clients.csv`, `/export/appointments.csv` | O | — | CSV download (UTF-8 BOM, CRLF; formula-like cells prefixed with `'`). Clients: reliability, tags, blocked, consent timestamps. Appointments: staff, service and client per row. PIPEDA / Law 25 portability |

**Waitlist** (owner only; RLS `waitlist_owner`). Customers join from a fully booked day on `/book/[slug]` (D-16);
the owner gets in touch and marks the entry. When a booking is declined, cancelled or expires, every open entry that matches it (service, team member if chosen, day within its dates) gets one email with a link to `/book/[slug]?service=&date=&staff=`; the first to book gets the time (D-20). At most one offer per entry per 24 h (`waitlist.offered_at`, claimed by `claim_waitlist_offers`); booking a matching day marks the entry Booked (trigger `appointments_waitlist_booked`).

| Method & path | Auth | Request | Response |
|---|---|---|---|
| GET `/waitlist?view=open\|closed` | O | `open` = waiting + contacted (by first wanted day), `closed` = booked + removed (newest first); ≤200 | `{ items:[{id,status,dateFrom,dateTo,preferredTime,createdAt,customer:{id,name,email,phone},serviceId,serviceName,staffId,staffName}] }` |
| PATCH `/waitlist/:id` | O | `{ status: waiting\|notified\|booked\|expired }` (contacted = `notified`, removed = `expired`) | `{ entry }` · `404` not this business's |

### 3.7 Calendar, analytics, notifications
| Method & path | Auth | Response |
|---|---|---|
| GET `/calendar?weekStart` | S (own) / O | `{ days:[7 × {date,hours:{isOpen,openMin,closeMin,note},bookings:[{id,staffId,staffName,color,clientName,serviceName,start,end,status}]}] }` — 7 business-local days from `weekStart` (any weekday; Sunday included); hours via `packages/availability` (special day wins); pending/accepted/completed/no-show only |
| GET `/calendar/month?month=YYYY-MM` | S (own) / O | `{ days:[{date,total,pending}] }` — business-local dates of that month with pending/accepted/completed bookings (dates without any omitted); feeds the mini month calendar |
| GET `/analytics/summary?from&to` | O | `{ from,to,counts:{<every status>},revenue:{amount,currency},noShowRate,busiest:[≤5 {weekday,hour,count}],byStaff:[{staffId,completed,noShows}] }` — business-local dates inclusive, ≤ 366 days; aggregated in SQL (`analytics_summary`); revenue = completed bookings at `appointments.price` (snapshot of the service price when booked / when the service changes) |
| GET `/notifications?unreadOnly&limit&cursor` · POST `/notifications/:id/read` | S/O | `{ items:[{id,kind,title,body,appointmentId,isRead,createdAt}], nextCursor }` (own, active business, newest first) / `204` (`404` if not yours) |
| POST `/devices` · DELETE `/devices/:token` | signed in | `{ expoToken, platform }` → `204` (a token re-registered by another user moves to them) / `204` |

### 3.8 Billing
| Method & path | Auth | Request | Response |
|---|---|---|---|
| GET `/billing/status` | O | — | `{ status, trialEndsAt, plan, seats, currentPeriodEnd }` |
| POST `/billing/checkout` | O | `{ priceKey, seats? }` | `{ url }` (Stripe Checkout) |
| POST `/billing/portal` | O | — | `{ url }` |
| POST `/webhooks/stripe` | W | Stripe event | `200`; handles `checkout.session.completed`, `customer.subscription.created/updated/deleted`, `invoice.payment_failed/succeeded`; idempotent via `stripe_events` table |

### 3.9 Platform admin & cron
| Method & path | Auth | Notes |
|---|---|---|
| GET `/platform/businesses` · PATCH `/platform/businesses/:id/sms` `{enabled,note}` | A | writes `sms_audit` |
| GET `/api/cron/reminders` | C | hourly (`:07`); accepted bookings starting in 1–24 h, `reminder_sent=false` → customer email (+ SMS gate). `claim_due_reminders()`; rescheduling clears the flag |
| GET `/api/cron/trial-expiry` | C | daily (09:17 UTC); `expire_trials()`: ended `trialing` → `restricted` (no online bookings) → owner email + in-app row + push, once |
| GET `/api/cron/showup-prompts` | C | every 5 min; `claim_showup_prompts()`: accepted, started ≥ 5 min and < 24 h ago, unanswered → sets `showup_prompted_at` → assigned staff (owner if no account) row + push |
| GET `/api/cron/pending-holds` | C | every 5 min; owner escalation at 12 h, expiry at `hold_expires_at` (D-02) — `runPendingHolds()` (≤5 batches × 200 per RPC per run) |
| GET `/api/cron/expire-invites` | C | daily (09:27 UTC; `expire_staff_invites()` RPC) |
| GET `/api/cron/push-receipts` | C | hourly (`:37`); Expo receipts for tickets ≥ 15 min old (≤ 5 × 1000), prunes `DeviceNotRegistered` tokens |

Cron routes live **outside** `/api/v1`, accept `GET` only, reject any request without
`Authorization: Bearer $CRON_SECRET` (constant-time compare; `401`, or `503` when the secret is not configured),
are idempotent (safe to run twice), set `maxDuration = 60`, and process in batches. Each job claims rows in SQL
(flag set in the same statement, `skip locked`) before notifying, so overlapping runs never double-send.
Wrapper: `server/cron.ts` (`withCron`); jobs: `server/jobs/`. Schedules: `apps/web/vercel.json` (functions in
`yul1`, D-13). Response: `{ job, ms, …counts, more }` (`more` = batch cap hit, next run continues).

### 3.10 Realtime channels (Supabase)
`appointments` (Postgres changes, publication `supabase_realtime`; RLS applies per subscriber) filtered by
`business_id` (owner) or `staff_id` (staff) — `appointmentsSubscription()` in `packages/shared/src/realtime.ts`.
Any change invalidates `appointmentChangeKeys()` (every booking-derived query, clients, analytics), debounced
300 ms; payloads are never written into caches. Web: `components/shell/LiveUpdates.tsx` in the admin and staff
shells; it sets the Realtime token from the session before joining (otherwise the socket is anonymous and RLS
filters everything out) and refetches once after a reconnect (missed events are not replayed). A booking moved
away from a staff member is not delivered to them (RLS hides the new row); their list catches up on the next
refetch (focus / navigation). Mobile: `hooks/use-live-updates.ts` in the role tabs (owner / staff), the
same subscription; it also refetches when the app returns to the foreground. `notifications` by user: published, no web consumer yet (the in-app inbox ships
with mobile push, Phase 4).

Request/response schemas for every endpoint above live in `packages/shared/src/schemas/` (`business`, `staff`,
`appointments`, `public`, `ops`); DB ↔ DTO mapping in `packages/db/src/mappers.ts`. The schemas are the contract —
where a cell above is abbreviated, the schema wins. Reliability badge: `red` at ≥ 2 no-shows, `warn` for any other
no-show or late cancel (`reliabilityBadge()`).

## 4. Shared logic strategy
| Package | Contents | Used by |
|---|---|---|
| `packages/shared` | Zod schemas for every request/response above; `ENDPOINTS` registry + typed API client + OpenAPI builder; DTO types; `errors.ts` codes; `copy` microcopy; `brand.ts`; env schemas; constants (`SLOT_MINUTES`, `SHOWUP_DELAY_MIN=5`, `WEEKDAYS`); `query-keys.ts`; date/time helpers (`fmtMin`, `parseMin`); booking screen rules shared by web and mobile (`appointments.ts`:
`TAB_QUERY`, `pendingRouting`, `canCancel`, `showUpAction`; `dashboard.ts`: `dashboardWindows`; `booking-form.ts`: `eligibleStaff`, `isSlotError`; `calendar-grid.ts`: `buildCalendarGrid`, `mondayOf`, `monthCells`; `staff.ts`: `hoursSummary`, `initials`, `fitWithin`; `portal/`: the staff portal's `PortalSource` seam); i18n (`i18n.ts`: `LOCALES`, `AVAILABLE_LOCALES`, `resolveLocale`, `dirFor`, `intlLocale`; `copy/<locale>.ts`, `getCopy`, `plural`, `translateValidation`; D-19) | web, mobile, api, widget |
| `packages/availability` | `freeStarts()`, `validateBooking()`, `bizFor()` (special day > weekday), `staffWindow()`; pure, fully unit-tested (cases from PRD) | web, mobile, api |
| `packages/widget` | Embeddable booking widget loader (`dist/widget.iife.js`, served at `/widget.js`) and the iframe `postMessage` protocol (D-15) | shops' websites, web |
| `packages/ui-tokens` | colour/type/spacing, light+dark → CSS vars / Tailwind theme / RN theme | web, mobile |
| `packages/db` | generated Supabase types, row↔DTO mappers | api, web server, mobile |
| Not shared | UI components (web DOM vs RN), navigation, push registration, file pickers | — |

Internal packages are consumed as TypeScript source (`exports` → `src/*.ts`); Next.js transpiles them
(`transpilePackages`) and Metro resolves them through the workspace. No separate build step for packages.

Rule: if logic decides *who can book when* or *what a payload looks like*, it lives in `shared`/`availability`,
never in an app.

Web admin UI: every `/admin` page renders inside `app/admin/layout.tsx` (auth + onboarding redirects, then
`components/shell/AdminShell`). Client screens get the active business from `useActiveBusiness()` and pass its
`businessId` to every `api.call` (sent as `X-Business-Id`; D-01: first membership in the MVP). Theme preference is
UI-only (`localStorage`, applied before paint by `public/theme-init.js`); server data never goes there.

Languages (D-19): the root layout resolves the request locale (`lib/i18n/server.ts`: `locale` cookie, else
`Accept-Language`, limited to `AVAILABLE_LOCALES`) and sets `<html lang dir>`. Server components and metadata use
`await getServerCopy()`; client components `useCopy()` (`CopyProvider` in `app/providers.tsx`, which also switches
Zod's built-in messages). Forms wrap their resolver in `localized()` so the shared schemas' messages show translated;
dates and numbers go through `dateFmt` / `numberFmt` (`lib/i18n/intl.ts`) or helpers that take the locale. The
`LanguagePicker` sets the cookie and, signed in, `user_metadata.locale`, then reloads; the proxy and the sign-in form
restore an account's saved language on a new browser. Route handlers take the locale from the request
(`requestLocale(req)`): public booking stores it on the customer; invites go in the inviter's language. The
notifications service words each message for its recipient (customer: `customers.locale`, else the owner's; team
members: their saved language), including the `notifications` rows. Supabase's auth emails
(`supabase/templates/*.html` and their subjects) branch on `.Data.locale`. Business-entered text on public pages is wrapped in
`<bdi>` so its reading order comes from its own words on a right-to-left page. The root layout hands the request's copy to
`CopyProvider` (client components read it with `useCopy`), so the browser bundle carries no translations; Zod's own
messages for the page language load on demand.
Mobile data cache (`apps/mobile/src/lib/query-client.ts`): one QueryClient persisted to AsyncStorage (key
`query-cache`) for 24 h, dropped on a new app version and wiped (memory + disk) on sign-out. Queries refetch when
the app returns to the foreground. Mutations use `networkMode: 'always'` and no retry: offline they fail with an
error at once and are never queued (decisions and show-up answers must not go out later by themselves). The
cache is app-sandboxed but not encrypted; it holds what the screens loaded (e.g. client names and phones).

Mobile: `LocaleProvider` (`apps/mobile/src/providers/locale.tsx`) picks the language saved on the device
(SecureStore), else the device's (`Intl`), and offers `useCopy()`; the picker saves on the device and the account,
and sign-in adopts the account's language (same rule as the web). `applyLocale` switches Zod's messages and
`I18nManager`'s direction, which React Native applies on the next launch. `authErrorMessage` and
`translateFormErrors` live in `packages/shared/src/copy` for both apps.
Setup wizard: `/admin/setup/{hours,services,team,share}` reuse the same API calls as the later Settings / Services /
Staff pages. The booking-link QR is rendered server-side from a module matrix (`lib/qr.ts`, `uqr`, no innerHTML) and
offered as a download at `GET /admin/setup/qr` (session cookie, SVG).

Staff portal: `/staff` (`app/staff/layout.tsx`: signed-in **staff** role only; owners are sent to `/admin`, and
staff opening `/admin` are sent to `/staff`). The screens (`components/portal/*`: Requests + Booking updates,
Appointments, Hours & time off, Services, Profile, and the show-up card) read and write only through a
`PortalSource` (`lib/portal/source.ts`): `liveSource` calls the API (`appointments.pendingMine/showUpDue/list/decide/
showUp`, `staffMe.*`, `services.list`) with query keys from `queryKeys` (booking lists under `appointments`, own
profile/hours/time off under `staff`); `previewSource` (`lib/portal/preview.ts`) serves sample data (Devon K.) for
the owner's `/admin/staff/preview` under separate `portal-preview` keys and its writes do nothing. "Booking
updates" are the staff member's own bookings decided in the last 14 days (no extra notifications needed).

Join: `/join/[token]` is public (not in the proxy's protected list) so the invite is checked before sign-in
(`invites.lookup`, token in the POST body). Signed out, it links to `/signup?next=/join/…&email=…` or
`/login?next=/join/…`. The confirmation email template always says `next=/onboarding`, so sign-up from an invite
leaves a `join_return` cookie (path `/auth`, 24 h, exact `/join/<token>` paths only, `lib/join-return.ts`) and
`/auth/confirm` returns there after a signup confirmation. Signed in, the screen takes name, role and weekly hours
(`joinFormSchema` → `toAcceptInvite`) and calls `invites.accept`, then opens `/staff?welcome=1` ("Welcome aboard
✓"). The photo is added later from the portal Profile tab: uploads need membership.

Mobile join: `app/join/[token].tsx` sits outside the signed-in group, so `<scheme>://join/<token>` and the
universal link `https://<domain>/join/<token>` (Android intent filter + iOS associated domain; the web serves
`/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` from `APPLE_TEAM_ID` /
`ANDROID_CERT_SHA256`, `/join/*` only) open it either way. Signed out, the token is saved in SecureStore
(`lib/pending-join.ts`) before going to sign-in or sign-up, and Home sends a signed-in user with a saved token back
to it, which also covers the confirmation email. The token is cleared on accept, on an unknown or expired invite,
and when the user leaves for the app.

Accessibility (D-18): WCAG 2.2 AA. Gold text uses `text-gold-text` (brand `text-gold` only on the dark
sidebar); text on rose / green fills uses `text-on-rose` / `text-on-success`; `packages/ui-tokens` tests every text
tone against paper, card and its tint. `prefers-reduced-motion` disables all transitions (globals.css). Errors from
loading data render `<ApiErrorNotice error={q.error} retry />` (Try again refetches every failed active query);
errors from actions render it without `retry`. Dialogs are native modal `<dialog>` (focus kept inside, Esc closes,
focus returns). `e2e/a11y.ts` `expectAccessible()` runs axe on a page or open dialog in both themes.
Phase 3 gate: `pnpm e2e` also runs the Playwright project `lighthouse` (after `desktop` and `mobile-400`, against
the same production build): Lighthouse mobile + desktop presets on `/book/mikes-luxury`, performance and
accessibility ≥ 90. Alone: `pnpm --filter web exec playwright test --project=lighthouse --no-deps`.

Marketing site (D-17): `app/(marketing)` (header + footer layout) serves `/` (landing), `/pricing` (prices from
`PRICING` in `packages/shared/src/pricing.ts`, `monthlyPrice()`; a browser-only calculator) and `/legal/[page]`
(`terms`, `privacy`, `cancellation`, statically generated from `copy/legal.ts`; draft banner + `noindex` until the
lawyer review). Copy uses `{product}`, `{entity}`, email and price placeholders filled by `siteValues()` from
`BRAND` + `PRICING`, so a rename or price change touches one file. Sign-up links the Terms and Privacy Policy; booking
and manage pages link the Privacy Policy (a new tab inside the widget).

Public booking: `/book/[slug]` loads the business on the server (`server/public-business.ts`, the same
`public_business` RPC as `public.business`; unknown slug → 404) and runs the steps in the browser
(`app/book/[slug]/BookingFlow.tsx`): service → team member or "Anyone available" (skipped when only one offers it) →
day strip (14 business-local days, plus a date field) and free times from `public.availability` only → details →
Turnstile (when `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is set) + `public.verifyStart` → 6-digit code → `public.verifyCheck` →
`public.createBooking` with an `Idempotency-Key` per chosen time. A `SLOT_TAKEN`-type error returns the visitor to the
time step with fresh times; the verification token (30 min, per email + business) is kept in memory, so the next
time books without a new code. The manage page `/book/[slug]/manage/[id]#<token>` reads the token from the URL
fragment (never sent to the server) and calls `public.viewBooking` / `public.cancelBooking`.

Embeddable widget (D-15): `packages/widget` builds one IIFE (`dist/widget.iife.js`, Vite) that `apps/web/scripts/widget.mjs`
copies to `public/widget.js` before `next dev` / `next build`. Snippet: `<script src="<app>/widget.js"
data-slug="<slug>" async>` (+ `data-mode="inline"`, `data-target`, `data-label`, `data-color="#rrggbb"`). It renders in a
Shadow DOM: button mode opens a native `<dialog>` with an iframe of `/book/<slug>?embed=1` (loaded on first open);
inline mode puts the iframe in the page. In embed mode the booking pages wrap themselves in `EmbedFrame`, which posts
`{ source: 'booking-widget', type: 'height' | 'close' }` to the parent (content height; Escape). The loader accepts
messages only from the app origin (taken from the script's own URL) and its own frame (`packages/widget/src/protocol.ts`).
Headers: `/book/*` sends `frame-ancestors *` and no `X-Frame-Options`; every other path `X-Frame-Options: DENY` +
`frame-ancestors 'none'`. The setup "Share" step shows the snippet; `/widget-demo.html?slug=…` is a stand-in shop site.

## 5. Data model (baseline, Phase 1)
All tables in `public`, RLS enabled on every table. Private helpers in schema `app_private` (not exposed).

- `businesses` (owner_id, slug = username (citext, unique), timezone, slot_minutes, subscription_status, trial_ends_at, sms_*)
- Membership is derived, not stored twice: owner = `businesses.owner_id`; staff = active `staff` row with
  `user_id`. RLS helpers `app_private.is_business_owner / current_staff_id / is_business_member` read these.
- `business_hours` (business_id, weekday 0–6, is_open, open_min, close_min)
- `special_days` (business_id, day, is_closed, open_min, close_min, note)
- `staff` (business_id, user_id? unique per business, display_name, role_title, bio, photo_url, email, phone, color, permission_level, is_active)
- `staff_hours`, `staff_time_off`, `services`, `staff_services`
- `staff_invites` (token_hash, business_id, name, email, status, expires_at, …)
- `customers` (business_id, name, email, phone, locale (D-19, nullable: language of the latest online request); unique (business_id, lower(email)))
- `appointments` (business_id, customer_id, staff_id, service_id, starts_at, ends_at, status, hold_expires_at,
  decided_by/at, decision_note, price (snapshot), show_up_*, showup_prompted_at, reminder_sent, manage_token_hash, …) + `EXCLUDE no_double_booking`.
  Trigger `appointments_lock_schedule` takes a per-staff advisory lock before any write that claims time, so
  racing writers queue and the loser fails the EXCLUDE check (`SLOT_TAKEN`) instead of deadlocking. Parallel
  retries with one `Idempotency-Key` replay the winner's booking. Covered by `concurrency.int.test.ts`
- `client_reliability`, `client_notes`, `client_tags`, `blocked_clients`, `reviews`, `waitlist`
- `cancellation_policies`, `subscriptions`, `stripe_events`, `notifications`, `push_tokens`, `sms_audit`

Public reads go only through `SECURITY DEFINER` RPCs / safe views (no staff email/phone, no customers/appointments).

Write rules worth knowing:
- Column-level grants: owners edit business *profile* columns only (billing, SMS, ownership are server-managed);
  staff edit their own profile columns only (`user_id`, `permission_level`, `is_active` via server RPCs).
- Staff never `UPDATE appointments` directly; decisions and show-up answers go through state-machine RPCs.
- RPCs in Phase 2 (security invoker, owner-checked, atomic): `set_business_hours(business, slot, weekdays jsonb)`,
  `save_service(business, service jsonb, id?, staff_ids?)`.
- RPCs in Phase 1: `register_business(...)` (SECURITY DEFINER, requires confirmed email, one owned business per
  account, default hours + policy) and `my_memberships()` (invoker).
- Storage (Phase 2): public-read buckets `logos/<businessId>/…` (owner writes) and
  `staff-photos/<businessId>/<staffId>/…` (owner or that staff member writes), 2 MB, jpeg/png/webp. Upload flow:
  `POST …-upload` → signed URL (signed as the caller, so storage RLS applies) → upload → save `publicUrl` with
  PATCH. The server only accepts `logoUrl`/`photoUrl` values inside that business's/staff member's own folder.
- Staff RPCs (Phase 2): `create_staff` (+ default hours), `owner_update_staff` (incl. `permission_level`),
  `deactivate_staff` (unlink login, keep history), `set_staff_hours`, `set_staff_services` (owner or self).
- Derived counters (Phase 2, `20261218000100_derived_counters.sql`): `client_reliability` and
  `businesses.avg_rating/total_reviews` are **recomputed** from source rows by SECURITY DEFINER triggers (never
  incremented, so retries cannot double count). Reliability: `total` = completed + no-show, `no_shows`,
  `late_cancels` = cancelled with `late_cancel`, `last_visit` = latest completed start.
