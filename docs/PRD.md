# Appointly — Product Requirements Document (PRD)

> Handoff from the Claude.ai prototyping conversation to Claude Code.
> Companion file: `CLAUDE.md` (architecture, conventions, code, execution plan).
>
> **How to read this document**
> - **[Built]** = exists and was tested in the single-file prototype (`legacy/appointly-admin.html`, published artifact v34).
> - **[Prior backend]** = exists in the earlier multi-file Appointly codebase (Express + Supabase + Expo + Next.js, ~81 files / `appointly-complete.zip`).
> - **[Proposed]** = my recommendation for production; **not yet decided by you**. Anything in section 7 under "Open decisions" needs your call.
> - Facts that conflict between sources are called out explicitly, not silently resolved.
>
> **Decisions made since this was written are in `docs/DECISIONS.md` and override this file where they differ**
> (notably D-01 multi-business membership, D-02 pending requests hold the slot, D-12 flat pricing).

---

## 1. Project Overview & Go-To-Market Vision

### 1.1 What Appointly is
Appointment-booking SaaS for small service businesses (barbers, beauty, vets, workshops). One subscription gives a business:
- an **admin dashboard** (web) for the owner,
- a **staff portal** where each employee logs in to manage their own hours, services, bookings and profile,
- a **public customer booking page** (`/book/[slug]`) and an **embeddable booking widget**,
- a **vendor mobile app** (React Native/Expo),
- automated **email / push / (opt-in) SMS** notifications and 24h reminders.

Demo tenant used throughout the prototype: **"Mike's Luxury"** barbershop with staff **Devon K., Marcus B., Aisha M.**

### 1.2 Core value proposition
1. **Bookings go to the right person.** A customer books a specific staff member; that staff member (not just the owner) accepts or declines.
2. **Never double-book, never offer impossible times.** Free times are computed from shop hours, per-day hours, special days, the staff member's own hours/time off, service duration, and already-accepted bookings.
3. **Know your risky clients before you say yes.** Reliability badges (no-shows, late cancels) and client detail appear on every pending request.
4. **Close the loop on no-shows automatically.** 5 minutes after start, the *assigned staff member* is asked "Did X show up?" (✓/✕); the answer feeds the client's reliability record.
5. **Staff self-service.** Staff set their own hours, time off, services and photo — the owner just invites them.

### 1.3 Target audience
- Primary buyer: **owner-operators of small appointment businesses (1–10 staff)** — barbershops, salons/beauty, vet clinics, workshops. Based in **Ontario, Canada** (legal docs: Toronto jurisdiction, PIPEDA/CASL) with GDPR language for EU.
- Secondary users: **staff** (barbers/stylists) and **end customers** who book online.

### 1.4 Personas and pain points
| Persona | Pain points | What Appointly gives them |
|---|---|---|
| **Owner (Mike)** | No-shows and last-minute cancels cost revenue; double bookings; chasing staff for availability; business hours change (closes 9 PM some days, holiday closures) | Reliability warnings on pending bookings; hours per day + special days; staff-owned availability; staff-name calendar; billing/seat management |
| **Staff (Devon/Marcus/Aisha)** | Owner books them into times they can't work; no visibility of their own day; must be told by owner whether client showed | Own login; accept/decline requests with availability warnings; own schedule/time-off; show-up prompt for *their* clients |
| **Customer** | Can't tell who's free; slow confirmations; no reminders | Pick service + staff + a real free time; email confirm; 24h reminder |
| **Platform admin (Jac / Appointly staff)** | Must enable paid add-ons (SMS) per business | Admin API with audit log (`sms_audit`) |

### 1.5 Business goals
- Launch a production **web + mobile** product with **self-serve signup → 30-day trial → paid subscription**.
- Differentiate on **no-show protection** and **staff-level accountability** (vs. Booksy-style owner-only flows; a Booksy gap analysis produced the service catalog, staff profiles, client cards, analytics and QR code features).
- Keep ops lean: Supabase + Vercel + Railway.

### 1.6 Monetization — ✅ DECIDED (Dec 17, 2026; items marked ❓ still open)
| Rule | Decision |
|---|---|
| Currency | **CAD** (set `currency` default to CAD for businesses, services and Stripe prices) |
| Owner seat | The business account is itself a seat: **$1.00/day** |
| Staff seat | **$0.50/day per staff member** — **anyone listed as staff counts, with or without a login**; no free staff included |
| Billing cycle | **Billed on the 1st of every month** (calendar-month billing) |
| Seat changes | Adding/removing staff **takes effect at the next billing date** |
| Trial | **14 days** free (matches the legal text; change DB default `trial_ends_at` from 30 → 14 days and `TRIAL_DAYS=14`) |
| After trial | Read-only until a paid plan is active (existing Terms wording) |
| Cancellation/refunds | Per Cancellation Policy page: effective end of period; no partial refunds except billing error or Ontario CPA 2002 |
| SMS | Opt-in add-on enabled per business by platform admin (pricing ❓) |

Example monthly price (30-day month): owner only $30 · owner + 1 staff $45 · owner + 3 staff $75 (CAD, before tax).

**❓ Still to decide (needed before Stripe work):**
1. **Monthly amount:** `$1/day × days in that month` (28–31 days; invoice varies) **or** a flat $30 owner + $15 per staff? Recommend flat monthly prices, marketed as "$1/day".
2. **First invoice:** billing is on the 1st, but the trial ends on an arbitrary day. Charge a **partial first month** (prorated to month end) or start billing on the 1st after the trial ends (free days)? 
3. **Seat count rule given "changes apply next billing date":** a staff member added on the 2nd would be free until the next 1st if seats are snapshotted on the invoice date, and one added on the 30th would be charged a full month. Recommended: **invoice on the 1st for the seats listed on that day; additions mid-month are free until the next invoice** (simple, matches your rule) — or charge on **peak staff count during the month** (fairer, slightly more complex). Removed staff stop being charged from the next invoice.
4. ~~**Card up front** during the 14-day trial?~~ No card (D-17). Are staff seats free during the trial? (Assumed yes: free.)
5. **Tax:** Ontario HST 13% — show prices before tax and use Stripe Tax? 
6. **What counts as "listed":** `is_active = true` staff rows (deactivated/removed staff don't count). Confirm.

**Implementation notes:** Stripe subscription with two items — `owner` price (quantity 1) and `staff_seat` price (quantity = active staff count) — billed monthly with `billing_cycle_anchor` = 1st of month and `proration_behavior: 'none'` (this implements "apply at next billing date"). Sync quantity from `COUNT(vendors.staff WHERE is_active)` when staff are added/removed (Stripe applies it from the next cycle with no proration). Marketing copy: "$1/day for your business + $0.50/day per team member, billed monthly. 14-day free trial."

---

## 2. Complete Feature Specification & User Flows

### 2.1 Feature inventory

#### MVP (all **[Built]** in the prototype unless tagged)
**Admin dashboard (owner)**
- Panels: Dashboard, Calendar, Appointments, Clients, Staff, Services, Reviews, Billing, Settings.
- Dashboard stat count-up animations; mini month calendar.
- **Appointments**: tabs incl. Pending Approval, Confirmed, Done/No-show, Declined (web also: Cancelled, Expired; history tabs newest first; booking details in a side drawer with show-up and cancel); New/Edit booking modal with service, staff, date, time picker, notes (client: search existing or add new; owner bookings are confirmed at once; times = free starts from the availability engine, "· right after a booking" labelled; a time taken meanwhile shows "That time was just taken. Pick another time." and the list reloads).
- **Pending approval** rows: ✓ accept / ✕ decline; expandable client detail; reliability badge; routing to staff (see 2.3).
- **Calendar** (Mon–Sat week view): rows per booking slot from the week's widest open-day envelope; each booking shows the **staff member's name chip** (not client name) in that staff member's colour; **two staff in the same slot are shown together**; dashed outline = pending; shaded = shop closed; continuation "↳ Name" cells across a booking's duration. Web: the week shows every open day (Sunday or a special day included; a closed, empty day is hidden), week navigation + a mini month calendar (days with bookings marked, picking a day shows its week); chips open the booking's details; no-shows are not drawn (they no longer block the chair).
- **Staff management**: add/edit/remove staff, **photo upload** (replaces initials circle; resized to 256 px JPEG client-side), role, colour.
  Web: `/admin/staff` — team list with hours summary, "Add without login", Edit (photo, profile, colour), invites
  with "Send new link" (the old link stops working; the new one is shown to copy or open in the email app) and
  Revoke, and two-tap "Remove access". Former members are listed by name.
- **Services**: name, duration ("45 min"), price, icon, "any staff / selected staff".
  Web: `/admin/services` — also category, clean-up time after and description; "Remove" (two taps) hides a
  service from booking and lists it under "Removed services" with **Restore** (past bookings keep it).
- **Clients**: histories, no-show rate, risk flags. Web: search by name, email or phone; badge "⚠ 2 no-shows · 1 late cancel" (red at ≥ 2 no-shows, amber otherwise); detail with contact, reliability figures, recent bookings, team-only notes, tags and "Block from booking online" (owner; existing bookings stay); CSV download (owner).
- **Settings → Business Hours & Booking Slots**: per-weekday on/off + open/close; **slot length 15/30/45/60 min**; **special days** (date, closed or custom hours, note).
  Web `/admin/settings` (owner) also holds the business profile (name, address, phone, about, Google Maps link,
  time zone, pricing tab, logo ≤512 px PNG), the cancellation policy (notice hours, a stated late-cancel fee that
  the app does not charge, policy text) and SMS status (read-only; enabled by platform support).
- **Staff portal access** card: "✉️ Invite Staff", list of active staff (hours summary, "Remove access" two-tap confirm) and pending invites (Copy link / Revoke).
- **👁 Preview staff portal** (admin-only; sample Devon K. data; nothing saved). Web: `/admin/staff/preview` renders the real portal screens with sample data; every save says "Preview: nothing was saved."
- **Legal footer pages**: Terms of Service, Privacy Policy (PIPEDA/CASL/GDPR), Cancellation & Refund Policy. Governing law: Ontario; courts of Toronto. Contact addresses: privacy@, billing@, support@, legal@appointly.com. Entity text: "Appointly Inc., Toronto, Ontario, Canada · Registered in Ontario".
  - *Web build (Phase 3, D-17):* landing `/`, `/pricing` (prices, calculator, FAQ) and `/legal/terms|privacy|cancellation`, a draft corrected to match the product (Law 25, Canadian hosting, service providers; unverified security and compliance claims removed), shown with a "Draft, pending legal review" banner and not indexed until review. Trial: no credit card.
- Light/dark theme (system + explicit `data-theme`).

**Staff portal** (each staff member, own login)
- Tabs: **Requests** (default), **Appointments**, **Hours & time off**, **Services**, **Profile**.
- Accept/decline booking requests addressed to them, with reliability badge + availability warning (`_availNote`).
- "Booking updates" feed (admin accepted/declined on their behalf).
- Weekly hours editor (per-day active, start, end), time-off ranges with reason.
- Services they offer (checkbox list).
- Profile: name, role, email, bio?, photo.
- Show-up prompt for their own confirmed appointments.
- Web `/staff` (staff role; owners use `/admin`): "Booking updates" lists the staff member's own bookings accepted or
  declined in the last 14 days (by them or the owner). On **Services**, a service the owner set to "Any team member"
  shows ticked and locked ("Offered by the whole team"); only "selected staff" services are a choice.

**Customer booking** **[Prior backend]**: `/book/[slug]` (service picker, staff picker, slot picker, confirm page), embeddable Shadow-DOM widget.

**Vendor mobile app** **[Prior backend]**: Login/Register, Dashboard, Appointments list/detail, Slots, Profile + share link/QR, Notifications, Billing, Settings, **9 languages incl. RTL Arabic** (en, es, fr, ar, pt, hi, zh, ta, pl).

**Notifications** **[Prior backend]** — matrix:
| Event | Email | Push | SMS |
|---|---|---|---|
| Customer submits booking | Always | Always | If enabled |
| Vendor accepts | Always | — | If enabled |
| Vendor declines | Always | — | If enabled |
| 24h reminder (hourly cron) | Always | — | If enabled |
| Trial expiry (cron) | Always | Always | If enabled |

#### Phase 2 (discussed, not built, or only partially built)
1. **Real multi-tenant backend for the staff/booking flows** (prototype keeps bookings in the DOM; only invites/staff/decisions/outcomes/notices/settings are in the shared db).
2. **Automated invite emails** (prototype only opens a `mailto:`; page cannot send email).
3. Calendar for **Sunday / any open day** (prototype grid is Mon–Sat).
4. **Copy hours across days** (bulk edit) — not built.
5. **Pending bookings reserving time** — currently they do *not* reserve a slot until accepted.
6. Admin-created bookings visible to the staff portal (today staff only see rows present in static page data + db notices/decisions).
7. Waitlist (table exists in schema 001), cancellation fees/deposits (`cancellation_policy` table exists), reviews, client notes/tags, blocked clients.
   - *Web build (Phase 3, D-16):* a fully booked day on `/book/[slug]` offers **Join the waitlist** (name, email + code, optional phone, from/until dates, preferred time); owners see **Waitlist** in the admin menu and mark entries Contacted / Booked / Remove. A completed visit sends one "How was your visit?" email; the customer rates 1–5 stars on the booking's manage page. When a matching time frees up (declined, cancelled or expired booking), everyone waiting for it gets an email and the first to book gets it (D-20); at most one such email per entry per day; booking it marks the entry Booked.
8. Analytics, Stripe billing UI, QR code, share link (prior backend/mobile).
9. Customer-facing reliability policy (e.g., require deposit for flagged clients) — *not discussed; suggestion only*.

### 2.2 Core user flows

**A. Owner onboarding [Prior backend → to be rebuilt]**
1. Register (`username`, email, password, business name, address, phone) → Supabase Auth user + `vendors.businesses` row (`subscription_status='trialing'`).
2. Set business hours (Settings), add services (name, duration, price), add staff.
3. Share booking link `/book/<profile_slug>` / QR / widget snippet.
   - *Web build (Phase 3, D-15):* the snippet is `<script src="…/widget.js" data-slug="<slug>" async></script>`: a floating **Book now** button that opens the booking page in a dialog, or `data-mode="inline"` to show it in the page. It is shown with a Copy button on the setup "Share" step.
4. Invite staff (flow C).

**B. Customer booking**
1. Open `/book/<slug>` → choose service → choose staff (or "any") → choose date → see **only free start times** (algorithm in CLAUDE.md §6.1) → enter name/phone/email/note → submit.
2. Booking is created `pending`, routed to the chosen staff member (flow D). Customer receives "request received" email.
   - *Web build (Phase 3):* before the booking is sent the visitor confirms their email with a 6-digit code (D-14; Cloudflare Turnstile when configured). "Anyone available" books the first free team member at that time. If the time is taken meanwhile, the visitor is sent back to pick another and does not need a new code. The confirmation screen and every email link to `/book/<slug>/manage/<id>`, where the customer sees the status and can cancel (with an optional reason; a late cancellation is flagged).
3. On accept → confirmation email (+SMS if enabled); on decline → decline email.
4. 24 h before: reminder email (+SMS if enabled).

**C. Staff invitation & join [Built]**
1. Admin → Staff → **✉️ Invite Staff** → enters *Name (as shown on bookings)*, *Email*, *Role / title*.
2. App creates `invites/<token>` (12-char token from alphabet `abcdefghijkmnpqrstuvwxyz23456789`) with `status:'pending'`, shows personal link `JOIN_BASE + '#join-' + token`, **Copy** button and **✉️ Open in email app** (`mailto:` with prefilled body).
3. Staff opens link while signed in → "Checking your invitation…" → join screen **"Join <Business>"** → *Your profile* (name, role, email, photo) + *Weekly hours* → **Create my profile**.
4. Creates `staff/<userId>` (random colour, schedule, `timeOff: []`, services = all, `apptName` = invite name, `inviteToken`, `joinedAt`) → hash cleared → portal opens, toast **"Welcome aboard ✓"**.
   - *Web build (Phase 3):* `/join/<token>` works signed out too: "Sign in required" with **Create account** (email prefilled; the confirmation link returns to the join screen) or **I already have an account**. Weekly hours start at Mon–Fri 9–5. The photo is added afterwards from the portal's Profile tab (uploading needs membership). A used, revoked or unknown link shows "Invitation not found"; an expired one asks for a new invite.
5. Admin list flips the invite to an active staff row.
6. Revoke: delete `invites/<token>`. Remove access: delete `staff/<id>` (two-tap confirm).

**D. Booking request routing and decision [Built]**
1. Pending booking has an assigned staff name (`data-staff`).
2. If that staff name matches a staff doc with a login (`apptName || name`): admin's ✓/✕ are **hidden** and replaced with **"⏳ Waiting for <Name>"** + **"Decide myself"** link (override).
3. Staff sees it under **Requests** with: date/time, client, service, reliability badge, availability warning if any. Taps **✓ Accept** / **✕ Decline**.
4. Writes `decisions/<apptKey>` = `{accepted, client, service, date, time, staff, by:<userId>, at}`. Toast: **"Accepted — added to your schedule ✓"** / **"Booking declined"**.
5. Admin listener applies it: calls the same approve/decline function → row moves to Confirmed/Declined (`quiet` mode on initial load to avoid toast storm, `live` afterwards).
6. If admin decides himself: writes `decisions/<key>` with `by:'admin'` (ignored by `_applyDecision` to avoid loops) and a `notices/<token>` so the staff member gets a toast and a "Booking updates" entry.
7. If the staff member has **no** login, the admin ✓/✕ remain.

**E. Show-up check [Built]**
1. Staff client polls every 30 s (`SHOWUP_DELAY_MIN = 5`).
2. For each of *their* confirmed appointments with no outcome yet and `now ≥ start + 5 min`, show a bottom-right card: **"Did <Client> show up?" / "<time> appointment"** with ✓ (green) and ✕ (rose) round buttons (aria-labels "Showed up" / "No-show").
3. Writes `outcomes/<apptKey>` = `{showed, client, service, date, time, staff, by, at}`; toast **"<Client> marked as showed up ✓"** / **"<Client> marked as no-show"**; on failure the prompt may re-ask.
4. Admin listener → `markShowUp`: pill becomes **Done** (`pill-complete`) or **No-show** (`pill-cancel`); updates `clientHistories` (total, lastVisit, recent[], noShowRate%) and, for no-shows, `clientRiskFlags` (`noShows++`, note "No-showed on <date>. Review before approving future bookings."). Admin toast: **"<Client> showed up ✓ (reported by staff)"** / **"<Client> did not show up (reported by staff)"**.
5. History: this replaced an earlier *admin-side* prompt, per your instruction "ask the staff … not the admin. Each person's appointment ask that particular person."

**F. Business hours change [Built]**
Admin edits weekday rows or adds a special day → **Save** → localStorage `appointly_biz` + db `settings/business` → all pickers/calendar/validation recompute; staff clients subscribe to the same doc.

### 2.3 Business rules (agreed)

**Booking time & availability**
- Booking slot length (grid): **15 / 30 / 45 / 60 min** (45 added on request). Default **30**. Some services take 30 min, so 30-min booking must be possible.
- Default hours: **Mon–Sat 9:00 AM–6:00 PM; Sunday closed.** Admin can extend (e.g., close at **9 PM**) — pickers allow 5:00 AM–11:30 PM in 30-min steps.
- **Per-weekday hours** + **special days** (closed, or custom open/close, optional note). **A special day wins over the weekday.**
- `BIZ.open/close` = widest window across open days (used for the calendar's row envelope).
- **Free-start algorithm** (staff + date + service duration):
  1. Shop closed that day → "Shop is closed that day (note)".
  2. Staff on time off → "<Name> is on time off"; staff doesn't work that weekday → "…not working that day".
  3. Window = intersection of shop hours and staff's own hours.
  4. Candidates = every grid step in shop hours **plus the end time of every accepted booking** (so a new booking can start the moment another ends — labelled **"· right after a booking"** when off-grid).
  5. Keep candidates where `start ≥ lo`, `start + duration ≤ hi`, and no overlap with the staff's accepted bookings.
  6. Empty → "No free N-minute times for <staff>".
- Only **confirmed/done** bookings block time. **Pending bookings do not reserve** time (known limitation).
- Duration = parsed from the service's "N min" text; falls back to slot length.

**`saveAppt` validation** (for pending/confirmed bookings when time/service/date changed):
- Closed day → toast "The shop is closed on …".
- Outside that day's hours (including service duration) → toast.
- Outside staff's own window / on time off → toast.
- Overlap with the staff's accepted bookings → **"<Staff> already has a booking <a–b>. Pick another time."** (tested: Marcus busy 3:30–5:00 PM → free list 2:00, 2:30, 5:00 PM; 4:15 PM blocked.)
- Tested: Sunday booking blocked; Fri 12–8 special day picker 12:00–7:30 PM; Sat 10–4 picker 10:00–3:30 PM; 45-min grid 9:00, 9:45, 10:30, 11:15.

**Client reliability**
- `clientRiskFlags[name] = {noShows, lateCancel, note}`; badge text e.g. "⚠ 2 no-shows · 1 late cancel"; **red badge when noShows ≥ 2**.
- `clientHistories[name] = {total, noShowRate, lastVisit, recent[]}`.
- Lookup is case-insensitive by name (prototype); **production must key by customer id**.
- Shown beside pending bookings (admin) and in staff Requests.

**Staff identity**
- Staff doc id = claude.ai user id (prototype). Booking→staff matching is **by display name string** (`apptName || name`) — **production must use staff_id**.
- Staff can only change their own doc; admin owns invites/settings/notices.

**Photos**: optional; fallback = initials circle; client-side resize to 256 px JPEG.

### 2.4 Edge cases & error states (known)
| Situation | Behaviour |
|---|---|
| Invite link opened when not signed in | "Sign in required — Open this link while signed in to claude.ai." |
| Invite revoked/expired/unshared | **"Invitation not found"** card: "This link may have been revoked or expired, or your account might not have access to this page yet. Ask your admin to send a new invite and share the page with you." |
| Non-staff, non-admin opens portal | "No access" screen |
| Shared storage unavailable (local file) | Invite button toast: "Staff invites need shared storage — open the published page"; Team card: "Staff portal needs shared storage, which is only available on the published page." |
| Clipboard blocked | Toast "Select the link and copy it" and input is selected |
| Staff portal save fails | `_ptSave` toast; optimistic state is rolled back (time-off add/remove) |
| Time-off end before start | "End date is before the start date" |
| No time-off start | "Choose a start date" |
| Hours editor invalid | `hours.error()` message toast |
| Assigned staff has no login | Admin approves directly |
| Admin override | "Decide myself" |
| Decision arrives on first load | Applied silently (`quiet`) |
| Another surface already decided | `_applyDecision` ignores `by:'admin'` writes |

**Known limitations (explicitly told to you):** staff outside the org only hold *view* on the artifact and cannot write the db — they must be shared as Contributor (same email as invite) or be org members; Editor-level access would let them write everything (not recommended); rules can't stop a staff member deciding another's request if they bypass the UI. These are **platform constraints of the prototype and disappear with a real backend + RLS.**

---

## 4. Data Models & Database Schema

> Numbering note: sections 3, 6 and 7 (plan) live in `CLAUDE.md`. Section 4 and 5 follow here.

### 4.1 Existing production schema [Prior backend] — Supabase/PostgreSQL, two schemas: `vendors` and `customers`

```
vendors.businesses ── 1:N ── vendors.staff ── N:M ── vendors.services (via vendors.staff_services)
        │ 1:N                      │
        │                          └── 1:N vendors.time_slots (business_id, staff_id, service_id?)
        ├── 1:1 vendors.cancellation_policy
        ├── 1:N vendors.subscriptions
        ├── 1:N vendors.notifications ── (appointment_id → customers.appointments, SET NULL)
        ├── 1:N vendors.push_tokens
        └── 1:N vendors.sms_audit
customers.customers ── 1:N customers.appointments (customer_id, slot_id, staff_id, service_id)
                  ├── customers.reviews (→ appointments)
                  ├── customers.waitlist
                  ├── customers.client_notes (created_by_staff_id)
                  ├── customers.client_tags  UNIQUE(business_id,customer_id,tag)
                  └── customers.blocked_clients UNIQUE(business_id,customer_id)
```

Key tables (fields as in migration `001_initial_schema.sql`; uses `uuid-ossp`, `pgcrypto`):

| Table | Fields |
|---|---|
| `vendors.businesses` | id uuid PK; owner_id → auth.users; username UNIQUE; business_name; address; phone; email; logo_url; description; avg_rating numeric(2,1); total_reviews int; show_pricing_tab bool; pricing_info text; google_maps_link; **profile_slug UNIQUE**; is_active; stripe_customer_id; **trial_ends_at default now()+14d**; **subscription_status** ∈ trialing/active/past_due/canceled/restricted; sms_enabled, sms_enabled_at, sms_enabled_by; created_at, updated_at |
| `vendors.staff` | id; business_id; owner_id → auth.users (nullable); name; role default 'staff'; bio; photo_url; email; phone; **permission_level 1–5**; is_active; created_at |
| `vendors.services` | id; business_id; name; description; duration_mins default 30; price numeric(10,2); currency default 'USD'; category; image_url; is_active; display_order; buffer_mins |
| `vendors.staff_services` | PK(staff_id, service_id) |
| `vendors.time_slots` | id; business_id; staff_id; service_id; slot_datetime timestamptz; duration_mins; is_booked; is_blocked; UNIQUE(business_id, slot_datetime, staff_id) |
| `vendors.subscriptions` | stripe_subscription_id UNIQUE; stripe_payment_method_id; plan_status; current_period_start/end |
| `vendors.notifications` | business_id; appointment_id; title; body; is_read |
| `vendors.push_tokens` | business_id; expo_token; device_type; UNIQUE(business_id, expo_token) |
| `vendors.cancellation_policy` | hours_notice default 24; fee_type ∈ none/fixed/percentage; fee_amount; deposit_required; deposit_amount; deposit_type; policy_text; UNIQUE(business_id) |
| `vendors.sms_audit` | business_id; enabled; note; changed_at |
| `customers.customers` | name; phone; email (**UNIQUE globally** — see issue below); timestamps |
| `customers.appointments` | business_id; customer_id; slot_id; staff_id; service_id; **status ∈ pending/accepted/declined/cancelled**; note; owner_note; email_sent; reminder_sent; timestamps |
| `customers.reviews` | rating 1–5; comment; appointment_id |
| `customers.waitlist` | service_id; staff_id; preferred_date; date_end; preferred_time; status ∈ waiting/notified/booked/expired |

Indexes: slug (partial, active), stripe customer, sms (partial), slots by (business_id, slot_datetime) + partial "available" index, staff/services partial on `is_active`, appointments by business/status, reminder partial `(status, reminder_sent) WHERE status='accepted' AND reminder_sent=FALSE`, notifications `(business_id,is_read)`, reviews, push tokens.
Functions: `update_updated_at()` trigger, `refresh_business_rating()`, `get_public_business_profile(slug)`, `get_business_reviews(p_business_id, p_limit)`. Storage: logo bucket with owner upload/update + public read policies.
RLS (existing): owner manages own business/slots/staff/services/subscription/notifications; **public SELECT** on available slots, active staff, active services, reviews.

**Issues in the existing schema to fix (my review — [Proposed]):**
1. `customers.customers.email` is globally UNIQUE → one customer can't have separate per-business records/histories; a customer's no-show history would leak across tenants. Make customers **per-business** (`business_id` + unique(business_id,email)).
2. `customers.*` tables have `business_id` with no FK and **no RLS** in 001 (only reviews has a public-read policy) → add FKs + RLS before launch.
3. `appointments.status` lacks `done`/`no_show`/`confirmed` semantics the prototype uses.
4. `time_slots` (pre-generated slots) conflicts with the prototype's **computed availability** — see 4.3.
5. Migrations 003–005 are no-ops duplicating 001 → consolidate.
6. `public reads staff` exposes email/phone of every active staff → expose a view with safe columns.

### 4.2 Prototype data model (shared `db`, Claude artifact runtime) [Built]

Collections and document shapes (use these as the **behavioural contract** when rebuilding on Postgres):

```jsonc
// invites/<token>      — token = 12 chars from "abcdefghijkmnpqrstuvwxyz23456789" via crypto.getRandomValues
{ "name":"Devon K.", "email":"devon@x.com", "role":"Senior Barber", "status":"pending", "createdAt":"ISO" }

// staff/<userId>
{ "name":"", "role":"", "email":"", "bio?":"", "photo?":"data:image/jpeg;base64,… (256px)",
  "color":"<one of SP_COLOURS>",
  "schedule": { "Mon":{"active":true,"start":"9:00 AM","end":"6:00 PM"}, "Tue":{…}, … "Sun":{…} },
  "timeOff": [ { "id":"base36", "from":"YYYY-MM-DD", "to":"YYYY-MM-DD", "reason":"" } ],
  "services": ["Haircut","…"],            // subset of PORTAL_SERVICES
  "apptName":"Devon K.",                    // string used to match bookings (⚠ replace with staff_id)
  "inviteToken":"…", "joinedAt":"ISO" }

// settings/business   (admin write; everyone read)
{ "slot":30,
  "days": { "Mon":{"on":true,"open":540,"close":1080}, … "Sun":{"on":false,…} },   // minutes after midnight
  "exceptions": [ { "date":"YYYY-MM-DD", "closed":true|false, "open":720, "close":1200, "note":"Stat holiday" } ] }  // max 60
// legacy shape also accepted: { "open":540, "close":1080, "slot":30 }

// decisions/<apptKey>   — staff (or admin) accept/decline of a pending request
{ "accepted":true, "client":"", "service":"", "date":"Oct 21", "time":"2:30 PM", "staff":"Devon K.", "by":"<userId>|'admin'", "at":"ISO" }

// outcomes/<apptKey>    — show-up answer from the owning staff member
{ "showed":true, "client":"", "service":"", "date":"", "time":"", "staff":"", "by":"<userId>", "at":"ISO" }

// notices/<token>       — admin decision → staff notification
{ "kind":"accepted|declined", "staff":"Devon K.", "client":"", "service":"", "date":"", "time":"", "at":"ISO" }
```
`apptKey = [date,time,client,service].join('_').replace(/[^A-Za-z0-9]+/g,'-').slice(0,180)` — **string-derived; replace with appointment UUIDs.**

Declared permission rules (artifact runtime): `invites` read=interact/write=admin; `staff` read=interact/write=admin; `staff/{self}` write=interact; `notices` read=interact/write=admin; `outcomes` read=interact/write=interact; `settings` read=interact/write=admin; `decisions` default (read view / write interact).

Also local-only in the prototype: `localStorage['appointly_biz']`, in-memory `clientRiskFlags`, `clientHistories`, `CAL_EXTRA` demo bookings, appointment rows rendered in DOM (`.appt-row` with `data-name/service/staff/date/time`).

### 4.3 Proposed production schema additions [Proposed — migration `006`]
Design goal: keep the existing multi-tenant Supabase base, replace `time_slots` + string matching with **hours + appointments with ranges + exclusion constraint**.

```sql
-- 006_staff_portal_and_availability.sql  (PROPOSED — review before running)
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Login link for staff (replaces claude.ai user id)
ALTER TABLE vendors.staff
  ADD COLUMN IF NOT EXISTS user_id UUID UNIQUE REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS color TEXT,
  ADD COLUMN IF NOT EXISTS display_name TEXT;            -- name shown on bookings

CREATE TABLE vendors.staff_invites (
  token        TEXT PRIMARY KEY,                          -- store a hash in prod; 12-char random
  business_id  UUID NOT NULL REFERENCES vendors.businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL, email TEXT NOT NULL, role TEXT,
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','revoked','expired')),
  expires_at   TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '14 days',
  accepted_by  UUID REFERENCES auth.users(id), accepted_at TIMESTAMPTZ,
  created_by   UUID REFERENCES auth.users(id), created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE vendors.business_hours (                      -- per weekday
  business_id UUID REFERENCES vendors.businesses(id) ON DELETE CASCADE,
  weekday     SMALLINT CHECK (weekday BETWEEN 0 AND 6),    -- 0 = Monday
  is_open     BOOLEAN NOT NULL, open_min SMALLINT, close_min SMALLINT,
  PRIMARY KEY (business_id, weekday),
  CHECK (NOT is_open OR (open_min < close_min AND open_min >= 0 AND close_min <= 1440))
);
ALTER TABLE vendors.businesses
  ADD COLUMN IF NOT EXISTS slot_minutes SMALLINT NOT NULL DEFAULT 30 CHECK (slot_minutes IN (15,30,45,60)),
  ADD COLUMN IF NOT EXISTS timezone TEXT NOT NULL DEFAULT 'America/Toronto';

CREATE TABLE vendors.special_days (                        -- wins over weekday hours
  business_id UUID REFERENCES vendors.businesses(id) ON DELETE CASCADE,
  day DATE, is_closed BOOLEAN NOT NULL DEFAULT TRUE, open_min SMALLINT, close_min SMALLINT, note TEXT,
  PRIMARY KEY (business_id, day)
);

CREATE TABLE vendors.staff_hours (
  staff_id UUID REFERENCES vendors.staff(id) ON DELETE CASCADE,
  weekday SMALLINT CHECK (weekday BETWEEN 0 AND 6),
  is_working BOOLEAN NOT NULL, start_min SMALLINT, end_min SMALLINT,
  PRIMARY KEY (staff_id, weekday)
);
CREATE TABLE vendors.staff_time_off (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  staff_id UUID NOT NULL REFERENCES vendors.staff(id) ON DELETE CASCADE,
  from_day DATE NOT NULL, to_day DATE NOT NULL CHECK (to_day >= from_day), reason TEXT
);

-- Appointments become time ranges (replace slot_id coupling)
ALTER TABLE customers.appointments
  ADD COLUMN IF NOT EXISTS starts_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS ends_at   TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS decided_by UUID REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS decided_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS show_up    TEXT CHECK (show_up IN ('showed','no_show')),
  ADD COLUMN IF NOT EXISTS show_up_by UUID REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS show_up_at TIMESTAMPTZ;
-- status ∈ pending | accepted | declined | cancelled | completed | no_show
ALTER TABLE customers.appointments
  ADD CONSTRAINT no_double_booking EXCLUDE USING gist
  (staff_id WITH =, tstzrange(starts_at, ends_at) WITH &&) WHERE (status IN ('accepted','completed'));
CREATE INDEX idx_appt_staff_time ON customers.appointments (staff_id, starts_at);

-- Reliability counters (derived; maintain via trigger or view)
CREATE TABLE customers.client_reliability (
  business_id UUID, customer_id UUID REFERENCES customers.customers(id),
  total INT DEFAULT 0, no_shows INT DEFAULT 0, late_cancels INT DEFAULT 0, note TEXT,
  last_visit TIMESTAMPTZ, PRIMARY KEY (business_id, customer_id)
);
```

**Proposed RLS rules (mirror prototype permissions):**
- Owner: full access to rows of own `business_id`.
- Staff (`staff.user_id = auth.uid()`): `SELECT` own business's appointments **where `staff_id` = self** (or all, if you want shared calendar); `UPDATE` only `status`/`decided_*` on pending rows where `staff_id` = self; `UPDATE` `show_up*` only for own appointments after `starts_at + 5 min`; full CRUD on own `staff_hours`, `staff_time_off`, own `staff` profile columns (not `permission_level`, `business_id`, `user_id`).
- Public: only through RPC/views (`get_public_business_profile`, available-times function), never raw table SELECT on appointments/customers.
- Invites: owner CRUD; accept via `SECURITY DEFINER` function that validates token + expiry and links `auth.uid()`.

---

## 5. UI/UX Design & Copywriting Guidelines

### 5.1 Design system (prototype admin + web) [Built]
**Typography:** headings **Playfair Display** (600/700) — logo, page titles, modal titles; body **DM Sans** (300/400/500/600); base **14 px / 1.5**. (Tailwind web also defines `font-mono: DM Mono`.)
**Colour tokens (light):**
`--ink #111118` · `--ink-2 #44445a` · `--ink-3 #8a8aa4` · `--paper #f5f4f0` · `--card #ffffff` · `--border #e4e2da` · **`--gold #b8962e`** · `--gold-lt #fdf6e3` · `--gold-ring #d4b04a` · `--teal #2a7d6a`/`--teal-bg #eaf3f0` · `--rose #c0414a`/`--rose-bg #fdf0f1` · `--amber #d07a18`/`--amber-bg #fdf4e8` · `--purple #6b3fa0`/`--purple-bg #f3eefb` · sidebar `#0f0f14`.
**Dark overrides:** ink `#ededf2`, ink-2 `#a8a8be`, ink-3 `#6a6a80`, paper `#16161e`, card `#1e1e28`, border `#2e2e3e`, gold `#d4a843`, gold-lt `#221d0e`, teal `#3aaa8c`/`#0e1e1a`, rose `#e05a64`/`#1f0e10`, amber `#e09a3a`/`#1e1208`, purple `#9a6ad0`/`#140e1e`.
**Contrast adjustments (D-18, WCAG AA):** text tones changed so all text reaches 4.5:1 on paper, card and its tint. Light: ink-3 `#6a6a89`, teal `#297967`, amber `#a05e12`, success `#147b5f`. Dark: ink-3 `#87879b`, rose `#e05c66`, purple `#a174d3`. New tokens: `--gold-text` (`#836b21` light / `#d4a843` dark) for gold text, links and stars on light surfaces; the brand gold `#b8962e` stays for fills, rings and on the dark sidebar. `--on-rose` / `--on-success` (white in light, ink in dark) for text on rose / green buttons.
**Shape:** radius 12 px (cards) / 8 px (controls); shadow `0 1px 4px rgba(0,0,0,.06), 0 2px 12px rgba(0,0,0,.05)`; sidebar 220 px.
**Theme mechanism:** tokens on `:root`; `@media (prefers-color-scheme: dark)` for `:root:not([data-theme="light"])`; `:root[data-theme="dark"]` repeats; `color-scheme` set. **Always define all tokens on bare `:root`.**
**Staff accent:** success green `#1a9e7a` for accept/✓; rose for decline/✕.
**Layout:** fixed dark sidebar + main panel; panels toggled with a `panel-enter` animation; **≤ 680 px** the sidebar becomes an off-canvas drawer with overlay. Staff portal is a full-screen overlay (`position:fixed; z-index:500`), max-width column, cards (`.pt-card`), rows (`.pt-row`), inputs (`.pt-in`), buttons (`.pt-btn`, `.pt-btn.ghost`). Show-up prompt is bottom-right toast stack, z-index 600, respects safe-area insets.
**Responsiveness rules established:** page must work at ~400 px; no horizontal scroll; flex children with text get `min-width:0`/`overflow-wrap:anywhere`; wrap controls with `flex-wrap`; side gutter ≥ 16 px with `env(safe-area-inset-*)`.
**Calendar semantics:** staff colour chips; dashed border = pending; shaded cell = closed; "↳ Name" continuation for multi-slot bookings.

### 5.2 ⚠️ Visual-identity inconsistency to resolve
| Surface | Palette | Fonts |
|---|---|---|
| Prototype admin | Gold `#b8962e`, paper `#f5f4f0`, near-black sidebar | Playfair Display + DM Sans |
| Prior Next.js site (Tailwind) | Gold `#C9A84C`, canvas `#F7F5F0`, ink `#0A0A0F`, slate `#1C1C28`, coral `#E8745A`, sage `#4A9E7A`, lavender `#7C6FF7` | Playfair + DM Sans + DM Mono |
| Prior Expo app theme | **Violet `#6C63FF`**, accent coral `#FF6584`, bg `#0F0F14`, card `#1A1A24`, success `#22D3A5`, warning `#FFB547`, error `#FF5C5C` | Inter |
**Recommendation [Proposed]:** unify on the **gold/ink/paper** identity (admin + web already match; mobile should adopt it) and export one shared token file. **Needs your decision** (§7.3).

### 5.3 Tone of voice
Professional, calm, short, second person; names the person ("Did Marcus show up?"); explains *why* and *what next* in errors; no jargon; sparing emoji used as functional icons (✓ ✕ ⏳ ✉️ 👁 ⚠ 🔒). Never claims an email was sent when the page can't send it.

### 5.4 Microcopy inventory (verbatim from the build)
**Staff invite**
- Button: `✉️ Invite Staff` · Modal title: `Invite staff member`
- Hint: `They get a personal link to create their profile, then log in to manage their own hours and availability.`
- Fields: `Name (as shown on bookings)` (placeholder `e.g. Devon K.`), `Email`, `Role / title` (`e.g. Senior Barber`) · CTA `Create invite link`
- Result: `Invite ready for <Name>` · `Copy` · `✉️ Open in email app`
- Result hint: `This page can't send email by itself, so use the button above or paste the link into your own email. Staff must also be able to open this page: share it with them from the Share menu (as Contributor) using the same email address.`
- Email subject: `Join <Business> on Appointly`
- Email body: `Hi <Name>,\n\nYou've been invited to join <Business> on Appointly. Open this link while signed in, then create your profile and set your hours and availability:\n\n<link>\n\nThis link is personal to you.`
- Toasts: `Link copied ✓` · `Select the link and copy it` · `Invite revoked` · `Access removed`
- Team card: `<n> active · <m> invited` · empty: `No one has been invited yet. Use “Invite Staff” to send a personal sign-up link.` · status chips `● Active` / `Invite pending` · buttons `Copy link`, `Revoke`, `Remove access` → `Tap again to confirm`

**Join screen**
- `Checking your invitation…` · title `Join <Business>` · `Set up your profile and the hours you're available. You can change everything later from your staff portal.` · cards `Your profile`, `Weekly hours` (`Tick the days you work and choose your start and finish times.`) · CTA `Create my profile` · toast `Welcome aboard ✓`

**Staff portal**
- Tabs: `Requests`, `Appointments`, `Hours & time off`, `Services`, `Profile`
- Requests: `Booking requests` / `Clients who booked you. Accept to add it to your schedule, or decline.` / empty `No requests waiting for you.` / buttons `✓ Accept`, `✕ Decline`
- Warnings: `⚠ The shop is closed that day (<note>)`, `⚠ Outside shop hours that day (9:00 AM–6:00 PM)`, `⚠ You have time off on this date`, `⚠ You don't usually work on <Day>s`, `⚠ Outside your hours that day (<start>–<end>)`
- Updates feed: `Booking updates` / `Accepted and declined bookings assigned to you.` / `Accepted, added to your schedule` · `Declined`
- Hours: `Weekly hours` / `The days and times you're available for bookings.` / `Save hours` → `Hours saved ✓`; Time off: `Block out holidays or days you cannot work.` / `No time off booked.` / `Add time off` → `Time off added ✓` / `Time off removed`; fields `From`, `To (optional)`, `Reason (optional)`
- Services: `Services I offer` / `Clients can only book you for the services ticked here.` / `Save services` → `Services saved ✓`
- Profile: `My profile` / `You're signed in with your Claude account.` (⚠ change to the production auth wording) / `Save profile` → `Profile saved ✓`
- Toasts: `Accepted — added to your schedule ✓`, `Booking declined`, `New booking: <Client> · <date> <time>`, `Booking declined: <Client> · <date> <time>`
- Errors: `Invitation not found`, `Sign in required`, `One moment…` / `Loading your invitation.`

**Admin routing:** `⏳ Waiting for <Name>` · `Decide myself`
**Show-up:** `Did <Client> show up?` · `<time> appointment` · toasts above
**Business hours:** `Shop is closed that day (<note>)` · `<Name> is on time off` · `No free <N>-minute times for <Name|this day>` · `· right after a booking` · `<Staff> already has a booking <a–b>. Pick another time.` · `The shop is closed on …` · special-day list `No special days.` · hours summary format `Mon–Sat 9:00 AM–6:00 PM · Sun Closed`
**Legal banners:** Privacy `🔒 Appointly is compliant with PIPEDA (Canada), CASL, and GDPR (EU). Last updated: October 1, 2026` · Cancellation `⚠️ Review this policy before activating a paid plan. Last updated: October 1, 2026`
**Email/SMS templates** — see prior backend: `appointly-services/email.service.js` (branded HTML), `email.reminders.js`, `sms.service.js`, `smsGate.js`.

---

## 7. (PRD part) Unresolved questions & decisions needed from you
These are reproduced with the full execution plan in `CLAUDE.md` §7. Highest-impact ones:
1. **Pricing & trial** — decided in §1.6 (CAD, $1/day owner + $0.50/day per staff, billed on the 1st, 14-day trial); remaining details listed in §1.6.
2. **Auth provider for staff** — the prototype used claude.ai identity. Production: Supabase Auth (email/password + magic link + optional Google/Apple)? Staff invite = signed token + email via Resend.
3. **Booking model** — approve replacing pre-generated `time_slots` with computed availability + exclusion constraint (§4.3).
4. **Should pending requests reserve the slot** (e.g., soft-hold 15–30 min, auto-expire)?
5. **Who may decide a request**: only assigned staff (+ owner override)? What if staff doesn't respond (auto-escalate to owner after N hours)? (Prototype: no timeout.)
6. **Customer identity & reliability**: per-business records (recommended) vs shared network-wide no-show score (privacy/PIPEDA implications). Late-cancel counting rule (cancel < `hours_notice`?). Thresholds for badge colours (prototype: red at ≥2 no-shows).
7. **Visual identity unification** (§5.2) and mobile theme.
8. **Platforms**: one Expo app for owner+staff (role-based) vs separate? Is the customer experience web-only (PWA/widget) or also native?
9. **Languages**: keep 9 locales + RTL for mobile; extend to web/admin? Which at launch? → **Decided (D-11, D-19):** all 9 on web and mobile with RTL; shipped in stages (web: all 9 since stage 2; mobile in stage 3); drafts pending native review; legal pages English until legal review.
10. **Time zone & DST**: store UTC; per-business IANA zone (prototype uses naive local times and current year only).
11. **Calendar scope**: add Sunday/any open day and day/month views; multi-location?
12. **SMS**: stays opt-in/admin-enabled add-on? Twilio only? Cost pass-through?
13. **Legal**: legal text drafted by AI, not lawyer-reviewed; company incorporation/entity name, privacy contact addresses, retention periods (90 days / 2 years) need confirmation.
