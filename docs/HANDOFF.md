# HANDOFF.md — Appointly (prior handoff; superseded by root CLAUDE.md and docs/DECISIONS.md)

> Operating guide for Claude Code. Read this first, then `PRD.md` (product, flows, schema, copy).
> Section numbers match the handoff outline: **§3 Architecture, §6 Code & Logic, §7 Execution plan**. Sections 1, 2, 4, 5 are in `PRD.md`.

## 0. Ground rules for Claude Code
1. **Source of truth for behaviour** = `legacy/appointly-admin.html` (single-file prototype, published artifact v34, ~3,640 lines). Put your downloaded copy there. Port behaviour, don't redesign it, unless `PRD.md` §7 says a decision is open.
2. **Source of truth for backend** = the earlier multi-file codebase (`appointly-complete.zip`, 143 entries: `backend/`, `mobile-app/`, `frontend-web/`, `widget/`, `supabase/migrations/`). It is a **starting point with known defects** (see PRD §4.1 issues) — audit before trusting.
3. The prototype's staff/invite/decision data lived in a claude.ai artifact `db`. **Do not reproduce that runtime.** Replace with Postgres + RLS (PRD §4.3) while keeping the same document shapes as behavioural contracts.
4. Do not invent product decisions. Anything listed in PRD §7 / this file's §7.3 → ask the user.
5. Never put secrets in the repo. `.env.example` only.
6. Keep prototype conventions that were deliberately chosen: no data-carrying inline `onclick` HTML (use event listeners/components), escape all user text, optimistic UI with rollback on failed save, `quiet` vs `live` application of initial snapshot data.

## 3. Technical Architecture & Recommended Stack

### 3.1 What exists today
| Piece | Tech | State |
|---|---|---|
| Admin prototype | Single-file HTML/CSS/vanilla JS SPA, Claude artifact runtime (`db`, `user`) | **Built, tested** (Playwright) — behaviour reference |
| API | Node.js + Express (MVC: controllers/models/routes/middleware/services/jobs) | Prior backend, 81-file ZIP |
| DB / Auth / Storage | Supabase (PostgreSQL, Supabase Auth JWT, Storage for logos) | Migrations 001–005 |
| Vendor mobile | React Native + Expo, Zustand auth store, 9 i18n locales + RTL | Prior backend |
| Customer web + admin web | Next.js 14 App Router (+Tailwind) | Prior backend (`/admin/*` pages, `/book/[slug]`, `/confirm`) |
| Widget | Vanilla JS + Shadow DOM, Vite → `dist/widget.iife.js` | Prior backend |
| Payments | Stripe (webhook `POST /api/v1/billing/webhook`) | Prior backend |
| Email / SMS / Push | Resend (always), Twilio (opt-in via `sms_enabled`), Expo Push + FCM | Prior backend |
| Hosting | Vercel (web) + Railway (API) | Planned |
| Cron | Hourly `reminders.job.js` (24h reminders + trial expiry) | Prior backend |

### 3.2 Recommended production stack [Proposed — confirm in §7.3]
- **Monorepo** (pnpm + Turborepo): `apps/web` (Next.js 14+ App Router: marketing, `/book/[slug]`, `/admin`, `/staff`), `apps/mobile` (Expo, role-based owner/staff), `apps/api` (Express *or* fold into Next route handlers/Supabase Edge Functions — decide), `packages/ui-tokens`, `packages/availability` (pure TS, shared by web/mobile/api/widget), `packages/i18n`, `packages/types` (generated from Supabase), `packages/widget`.
- **Auth**: Supabase Auth. Roles: `owner`, `staff` (linked via `vendors.staff.user_id`), `platform_admin` (Appointly staff; replaces `x-admin-secret` header with a real role + audit).
- **Data access**: Supabase client with **RLS as the security boundary**; service-role key only server-side (cron, webhooks, invite acceptance).
- **Availability**: single shared pure function (§6.1) used by booking page, admin modal, staff request warnings, and server-side validation; **server revalidates and relies on the `EXCLUDE` constraint** to prevent races.
- **Realtime**: Supabase Realtime on `appointments` (replaces prototype `onSnapshot` for decisions/outcomes/notices).
- **Jobs**: pg_cron or Railway cron: 24h reminders; **show-up prompts are client-driven** (poll/Realtime) + a server job that sends a push/in-app prompt `start+5min` to the assigned staff.
- **Email**: Resend with verified domain; **invite emails sent server-side** (prototype could only `mailto:`).
- **Observability**: Sentry (web/mobile/api), structured logs (existing `logger.js`), PostHog or Plausible for analytics (decide).
- **CI/CD**: GitHub Actions (lint, typecheck, unit, Playwright e2e, migrations check) → Vercel preview/prod, Railway, EAS Build/Submit.

### 3.3 Architectural decisions & constraints already established
- Pending request is **addressed to one staff member**; owner has override ("Decide myself").
- Availability is **computed**, not pre-generated; only **accepted/done** bookings block time; pending don't.
- Admin calendar shows **staff names** (coloured), not client names; same-slot staff shown together.
- Business hours = per-weekday + special days (special day wins) + slot length ∈ {15,30,45,60}; max 60 special days stored.
- Show-up question goes to the **assigned staff member** (not admin), 5 min after start.
- Staff-owned data (hours, time off, services, profile) is edited by that staff member; owner-owned: invites, settings, notices.
- Invite links are personal tokens; page can't send email → production must.
- SMS is opt-in per business with audit log; email always on.
- Prototype limitation list (don't regress silently; fix in production): booking↔staff matching by **name string**, apptKey **derived from text**, current-year-only date parsing, in-DOM bookings, no timezone handling, reliability keyed by **name**, Mon–Sat calendar only.

### 3.4 Prototype runtime capabilities (for reference only)
`db` + `user` (contract 0.2.85). `user.id()`, `isOwner()`, `canEdit()`. Staff outside the org only had `view` and could not write → had to be shared as Contributor. Declared rules: see PRD §4.2. **None of this carries over.**

## 6. Existing Code, Prompts & Logic
> Verbatim from the published prototype (v34) unless marked *(port)*. There are **no LLM system prompts** in this project; all logic is deterministic code. The full file is the complete record; below are the load-bearing modules.

### 6.1 Business hours + availability engine (verbatim)
```js
const BIZ_DAYS = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const BIZ = {slot: 30, open: 540, close: 1080, days: {}, exceptions: []}; // open/close = widest window across open days
BIZ_DAYS.forEach(n => BIZ.days[n] = {on: n !== 'Sun', open: 540, close: 1080});
const _fmtMin = m => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')} ${Math.floor(m / 60) < 12 || m >= 1440 ? 'AM' : 'PM'}`;
const _isoOf = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function _bizRecalc() {
  const on = BIZ_DAYS.map(n => BIZ.days[n]).filter(d => d.on);
  BIZ.open = on.length ? Math.min(...on.map(d => d.open)) : 540;
  BIZ.close = on.length ? Math.max(...on.map(d => d.close)) : 1080;
}
function _bizSet(x) { // accepts {slot, days, exceptions} or the older single {open, close, slot}
  if (!x) return false;
  if (x.days) {
    const days = {};
    BIZ_DAYS.forEach(n => { const v = x.days[n] || {}; days[n] = {on: !!v.on, open: +v.open || 540, close: +v.close || 1080}; });
    BIZ.days = days;
  } else if (x.close > x.open) {
    BIZ_DAYS.forEach(n => BIZ.days[n] = {on: true, open: +x.open, close: +x.close});
  } else return false;
  if (x.slot > 0) BIZ.slot = +x.slot;
  if (Array.isArray(x.exceptions)) BIZ.exceptions = x.exceptions.filter(e => e && /^\d{4}-\d{2}-\d{2}$/.test(e.date)).slice(0, 60);
  _bizRecalc();
  return true;
}
function _bizFor(date) { // hours for one date: a special day wins over the weekday's usual hours
  const d = typeof date === 'string' ? new Date(date + 'T12:00:00') : date;
  if (!d || isNaN(d)) return {on: false, open: BIZ.open, close: BIZ.close};
  const ex = BIZ.exceptions.find(e => e.date === _isoOf(d));
  if (ex) return ex.closed ? {on: false, open: BIZ.open, close: BIZ.close, note: ex.note || 'Closed'} : {on: true, open: +ex.open, close: +ex.close, note: ex.note};
  const v = BIZ.days[BIZ_DAYS[(d.getDay() + 6) % 7]];
  return {on: v.on, open: v.open, close: v.close};
}
function _bizSummary() {
  const parts = [];
  BIZ_DAYS.forEach(n => {
    const v = BIZ.days[n], t = v.on ? _fmtMin(v.open) + '–' + _fmtMin(v.close) : 'Closed', last = parts[parts.length - 1];
    if (last && last.t === t) last.e = n; else parts.push({s: n, e: n, t});
  });
  return parts.map(p => (p.s === p.e ? p.s : p.s + '–' + p.e) + ' ' + p.t).join(' · ');
}
// Free start times for one staff member on one day: business hours, their own hours/time off, minus accepted bookings.
function _staffBusy(staff, iso, skipRow) {
  const out = [];
  document.querySelectorAll('#panel-appointments .appt-list .appt-row').forEach(r => {
    if (r === skipRow) return;
    const a = _rowInfo(r);
    if (a.staff !== staff || !/confirm|done/i.test(a.status)) return;
    const st = _parseApptStart(a.date, a.time);
    if (!st || _isoOf(st) !== iso) return;
    const m = st.getHours() * 60 + st.getMinutes();
    out.push({s: m, e: m + (_svcDuration(a.service) || BIZ.slot), client: a.client});
  });
  return out.sort((x, y) => x.s - y.s);
}
function _staffWindow(staff, iso) { // the staff member's own working hours / time off (only known once they have a login)
  const rec = Object.values(_staffDocs).find(x => (x.apptName || x.name) === staff);
  if (!rec) return null;
  if ((rec.timeOff || []).some(t => iso >= t.from && iso <= t.to)) return {on: false, why: 'on time off'};
  const c = rec.schedule && rec.schedule[BIZ_DAYS[(new Date(iso + 'T12:00:00').getDay() + 6) % 7]];
  if (!c) return null;
  if (!c.active) return {on: false, why: 'not working that day'};
  return {on: true, start: _mins(c.start), end: _mins(c.end)};
}
function _freeStarts(iso, staff, dur, skipRow) {
  const bf = _bizFor(iso);
  if (!bf.on) return {closed: bf};
  let lo = bf.open, hi = bf.close;
  const sw = staff ? _staffWindow(staff, iso) : null;
  if (sw && !sw.on) return {off: sw.why};
  if (sw) { lo = Math.max(lo, sw.start); hi = Math.min(hi, sw.end); }
  const busy = staff ? _staffBusy(staff, iso, skipRow) : [];
  const cand = new Set(), after = new Set();
  for (let m = bf.open; m < bf.close; m += BIZ.slot) cand.add(m);
  busy.forEach(b => { cand.add(b.e); after.add(b.e); }); // a new booking can start the moment an accepted one ends
  const list = [...cand].filter(m => m >= lo && m + dur <= hi && !busy.some(b => m < b.e && m + dur > b.s)).sort((x, y) => x - y);
  return {list, after, busy};
}
```
**Time-picker behaviour** (`_rebuildTimePicker`): no date → show full envelope grid; closed → `Shop is closed that day (note)`; off → `<Staff> is <why>`; empty → `No free <dur>-minute times for <staff|this day>`; off-grid starts tagged `· right after a booking`. Rebuilt on change of `apptDate`, `apptStaff`, `apptService`. When editing an existing booking, `_currentApptRow` must be reset **before** rebuilding (past bug: stale skip-row).

**Pure-TS port for `packages/availability`** *(port — written for this handoff, not yet run)*:
```ts
export type Hours = { on: boolean; open: number; close: number; note?: string };
export interface Busy { start: number; end: number }          // minutes, same day, accepted/completed only
export interface StaffDay { working: boolean; start?: number; end?: number; reason?: 'time_off' | 'not_working' }
export type FreeResult =
  | { kind: 'closed'; note?: string } | { kind: 'staff_off'; reason: string }
  | { kind: 'ok'; starts: number[]; afterBooking: Set<number> };

export function freeStarts(a: { shop: Hours; slot: 15|30|45|60; duration: number; staff?: StaffDay; busy: Busy[] }): FreeResult {
  if (!a.shop.on) return { kind: 'closed', note: a.shop.note };
  let lo = a.shop.open, hi = a.shop.close;
  if (a.staff) {
    if (!a.staff.working) return { kind: 'staff_off', reason: a.staff.reason === 'time_off' ? 'on time off' : 'not working that day' };
    lo = Math.max(lo, a.staff.start ?? lo); hi = Math.min(hi, a.staff.end ?? hi);
  }
  const cand = new Set<number>(), after = new Set<number>();
  for (let m = a.shop.open; m < a.shop.close; m += a.slot) cand.add(m);
  a.busy.forEach(b => { cand.add(b.end); after.add(b.end); });
  const starts = [...cand].filter(m => m >= lo && m + a.duration <= hi && !a.busy.some(b => m < b.end && m + a.duration > b.start)).sort((x, y) => x - y);
  return { kind: 'ok', starts, afterBooking: after };
}
```
Required tests (from the prototype's Playwright run): Marcus busy 3:30–5:00 PM, 30-min service → free includes 2:00, 2:30, **5:00 PM** (after-booking), excludes 3:30–4:30, 4:15; 45-min grid from 9:00 → 9:00, 9:45, 10:30, 11:15; Fri special 12–8 → picker 12:00 PM–7:30 PM (30-min svc); Sat 10–4 → last 3:30 PM; closed Thu/Sun → closed message; close at 9 PM → 24 slots, last 8:30 PM; 3:45 PM 30-min haircut on a 4:00 close blocked.

### 6.2 Booking request routing, decisions, show-up (verbatim)
```js
const _apptKey = (date, time, client, svc) => [date, time, client, svc].join('_').replace(/[^A-Za-z0-9]+/g, '-').slice(0, 180);

async function _decideRequest(a, accepted) {                       // staff side
  const rec = {accepted, client: a.name, service: a.service, date: a.date, time: a.time, staff: a.staff, by: _meId || 'preview', at: new Date().toISOString()};
  if (await _ptSave(() => _db.doc('decisions/' + a.key).set(rec), accepted ? 'Accepted — added to your schedule ✓' : 'Booking declined')) _decisions[a.key] = rec;
  if (_ptRefresh) _ptRefresh();
}
function _availNote(a) {                                           // warnings shown on the staff's request card
  const st = _parseApptStart(a.date, a.time);
  if (!st || !_prof) return null;
  const iso = st.getFullYear() + '-' + String(st.getMonth() + 1).padStart(2, '0') + '-' + String(st.getDate()).padStart(2, '0');
  const bf = _bizFor(st), sm = st.getHours() * 60 + st.getMinutes();
  if (!bf.on) return 'The shop is closed that day' + (bf.note ? ' (' + bf.note + ')' : '');
  if (sm < bf.open || sm >= bf.close) return 'Outside shop hours that day (' + _fmtMin(bf.open) + '–' + _fmtMin(bf.close) + ')';
  if ((_prof.timeOff || []).some(t => iso >= t.from && iso <= t.to)) return 'You have time off on this date';
  const day = SP_DAYS[(st.getDay() + 6) % 7], c = _prof.schedule && _prof.schedule[day];
  if (c) {
    if (!c.active) return "You don't usually work on " + day + 's';
    const m = st.getHours() * 60 + st.getMinutes();
    if (m < _mins(c.start) || m >= _mins(c.end)) return 'Outside your hours that day (' + c.start + '–' + c.end + ')';
  }
  return null;
}
function _routePendingRows() {                                     // admin side: hide ✓/✕ if assigned staff has a login
  document.querySelectorAll('#pendingList .appt-row').forEach(row => {
    const btn = row.querySelector('button[onclick^="approveBooking"]');
    if (!btn) return;
    const box = btn.parentElement, who = row.dataset.staff || '';
    const linked = !!who && Object.values(_staffDocs).some(s => (s.apptName || s.name) === who);
    let tag = row.querySelector('.route-tag');
    if (linked && !row.dataset.override) {
      box.style.display = 'none';
      if (!tag) { /* build "⏳ Waiting for <who>" + "Decide myself" (sets row.dataset.override='1' and re-routes) */ }
    } else { box.style.display = ''; if (tag) tag.remove(); }
  });
}
function _applyDecision(id, d, mode) {                             // admin applies staff decision; mode 'live' | 'quiet'
  const row = Array.from(document.querySelectorAll('#pendingList .appt-row')).find(r => _pendingKey(r) === id);
  const btn = row && row.querySelector('button[onclick^="approveBooking"]');
  if (!btn || d.by === 'admin') return;
  (d.accepted ? approveBooking : declineBooking)(btn, mode);
}
function _recordDecision(accepted, d) {                            // admin's own decision is recorded too
  if (!_db || !d.staff) return;
  _db.doc('decisions/' + _apptKey(d.date, d.time, d.name, d.service))
    .set({accepted, client: d.name, service: d.service, date: d.date, time: d.time, staff: d.staff, by: 'admin', at: new Date().toISOString()}).catch(() => {});
}
function _notifyStaff(kind, d) {                                   // admin accepted/declined → staff gets a notice
  if (!_db || !d || !d.staff) return;
  _db.doc('notices/' + _newToken()).set({kind, staff: d.staff, client: d.name || '', service: d.service || '', date: d.date || '', time: d.time || '', at: new Date().toISOString()})
    .catch(() => showToast("Couldn't notify " + d.staff, 'info'));
}
// Show-up (staff side)
const SHOWUP_DELAY_MIN = 5;
function _checkStaffShowUps() {
  if (!_prof || _preview) return;
  const now = Date.now();
  _myAppts().forEach(a => {
    if (!/confirm/i.test(a.status) || _outcomes[a.key] || _askedShow.has(a.key)) return;
    const start = _parseApptStart(a.date, a.time);
    if (!start || now < start.getTime() + SHOWUP_DELAY_MIN * 60000) return;
    _askedShow.add(a.key);
    _showUpPrompt(a.client, a.time, showed => _answerShowUp(a, showed));
  });
}
async function _answerShowUp(a, showed) {
  const rec = {showed, client: a.client, service: a.service, date: a.date, time: a.time, staff: _prof.apptName || _prof.name, by: _meId, at: new Date().toISOString()};
  if (await _ptSave(() => _db.doc('outcomes/' + a.key).set(rec), showed ? a.client + ' marked as showed up ✓' : a.client + ' marked as no-show')) {
    _outcomes[a.key] = rec;
    if (_ptTab === 'appts' && _ptRefresh) _ptRefresh();
  } else _askedShow.delete(a.key);
}
// Show-up (admin side): apply to row + reliability
function markShowUp(row, name, showed, quiet) {
  row.dataset.showUp = showed ? 'yes' : 'no';
  const pill = row.querySelector('.status-pill');
  const date = (row.querySelector('.appt-time')||{}).textContent || '';
  const svc  = ((row.querySelector('.appt-service')||{}).textContent || '').split(' · ')[0];
  if (pill) { pill.className = 'status-pill ' + (showed ? 'pill-complete' : 'pill-cancel'); pill.textContent = showed ? 'Done' : 'No-show'; }
  const h = clientHistories[name] || (clientHistories[name] = {total:0, noShowRate:0, lastVisit:date, recent:[]});
  h.total++; h.lastVisit = date;
  h.recent.unshift({service: svc, date, status: showed ? 'completed' : 'no-show'});
  const ns = h.recent.filter(r => r.status === 'no-show').length;
  h.noShowRate = Math.round(ns / Math.max(h.total, 1) * 100);
  if (!showed) {
    const f = clientRiskFlags[name] || (clientRiskFlags[name] = {noShows:0, lateCancel:0, note:''});
    f.noShows++;
    f.note = 'No-showed on ' + date + '. Review before approving future bookings.';
  }
  if (!quiet) showToast(showed ? name + ' showed up ✓ (reported by staff)' : name + ' did not show up (reported by staff)', showed ? 'success' : 'error');
}
```
**Production mapping:** `decisions`/`outcomes`/`notices` → single `UPDATE customers.appointments` (+ Realtime + notification row). `by:'admin'` loop-guard is unnecessary once there is one writer path. `quiet` (initial snapshot) → don't toast for rows older than page load.

### 6.3 Parsing, identity and invite helpers (verbatim)
```js
function _parseApptStart(dateStr, timeStr) {          // ⚠ uses current year, naive local time → replace with timestamptz
  const mons = {jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11};
  const d = /^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})/.exec((dateStr||'').trim());
  const t = /^(\d{1,2}):(\d{2})\s*(AM|PM)/i.exec((timeStr||'').trim());
  if (!d || !t || !(d[1].toLowerCase() in mons)) return null;
  let h = +t[1] % 12; if (t[3].toUpperCase() === 'PM') h += 12;
  return new Date(new Date().getFullYear(), mons[d[1].toLowerCase()], +d[2], h, +t[2]);
}
function inviteLink(t) { return JOIN_BASE + '#join-' + t; }
function _newToken() {                                // 12 chars, no ambiguous chars (0/1/l/o)
  const a = new Uint8Array(12); crypto.getRandomValues(a);
  return Array.from(a, b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
}
async function initPortal() {                         // role resolution order
  // 1. no runtime → just render team card
  // 2. owner (isOwner) → admin UI, startAdminTeam()
  // 3. staff/<me> exists → staff portal
  // 4. location.hash matches /^#join-([A-Za-z0-9]{8,64})$/ → join screen
  // 5. canEdit() → admin UI
  // 6. else → "No access" screen
}
```
Production: `#join-<token>` → `/join/<token>` route; token stored hashed; 14-day expiry (proposed); acceptance via SECURITY DEFINER RPC that links `auth.uid()` to `staff.user_id`.

### 6.4 Staff portal join / save patterns
```js
// Join: creates staff doc then enters portal
const doc = {...v, color: SP_COLOURS[Math.floor(Math.random() * SP_COLOURS.length)], schedule: hours.read(), timeOff: [],
  services: PORTAL_SERVICES.slice(), apptName: inv.name, inviteToken: token, joinedAt: new Date().toISOString()};
const ok = await _ptSave(() => _db.doc('staff/' + _meId).set(doc));
// Optimistic update with rollback (time off)
const prev = off; off = off.concat([{id: Date.now().toString(36), from: from.value, to: end, reason: why.value.trim()}]);
if (!await _ptSave(() => _db.doc('staff/' + _meId).update({timeOff: off}), 'Time off added ✓')) off = prev;
// _ptSave(fn, okToast?) is preview-aware: in "Preview staff portal" it shows a toast and writes nothing.
```
Other helpers to port from the file: `_h(tag, attrs, ...kids)` DOM builder (no innerHTML for data), `_ptAvatar` (photo or initials), `_resizePhoto` (256 px JPEG via canvas), `_photoPicker`, `_profileForm`, `_scheduleEditor` (per-day active/start/end with `error()`), `_schedSummary`, `_mins("9:00 AM")`, `_svcDuration(name)` (parses "45 min · …" from service list), `_getClientRisk(name)` (case-insensitive fallback), `enhancePendingRows`.

### 6.5 Admin calendar logic (summary — see `buildCalGrid` in the file)
- Row range = envelope of the week's open days' hours (special days included), step = `BIZ.slot`; Mon–Sat columns; closed days shaded.
- Each booking → chip with staff name in `_staffColourMap` colour; pending = dashed outline; multi-slot bookings add "↳ Name" continuation cells for `dur` minutes (default 45 for demo `CAL_EXTRA`).
- Real appointment rows (confirmed/pending) merged with demo data; header `#calCount`, `#calLegend`.
- Production: query `appointments` by week, group by slot/staff; keep same visual semantics.

### 6.6 Design tokens (verbatim) — see PRD §5.1 for the table
```css
:root{--sidebar-bg:#0f0f14;--sidebar-w:220px;--ink:#111118;--ink-2:#44445a;--ink-3:#8a8aa4;--paper:#f5f4f0;--card:#fff;--border:#e4e2da;
--gold:#b8962e;--gold-lt:#fdf6e3;--gold-ring:#d4b04a;--teal:#2a7d6a;--teal-bg:#eaf3f0;--rose:#c0414a;--rose-bg:#fdf0f1;
--amber:#d07a18;--amber-bg:#fdf4e8;--purple:#6b3fa0;--purple-bg:#f3eefb;--radius:12px;--radius-sm:8px;
--shadow:0 1px 4px rgba(0,0,0,.06),0 2px 12px rgba(0,0,0,.05);color-scheme:light}
/* dark: repeat all tokens under @media (prefers-color-scheme:dark){:root:not([data-theme="light"]){…}} and :root[data-theme="dark"]{…} */
```

### 6.7 Prior backend assets to reuse (review each)
- Notification matrix and SMS gate: `smsGate.js`, `SMS_ADMIN_GUIDE.md` (admin endpoints `PATCH /api/v1/admin/businesses/:id/sms`, `GET /admin/businesses`, `GET /admin/sms-enabled`, header `x-admin-secret` → **replace with role-based auth**).
- API docs (`appointly-final/API_DOCS.md`): auth (register/login/logout/refresh/forgot/reset), businesses (me, logo, public by slug), slots, appointments (public POST; PATCH accept/decline), billing, notifications. Base `https://api.appointly.com/api/v1`.
- Email/reminder services: `email.service.js` (branded HTML), `email.reminders.js`, `reminder.service.js`, `sms.service.js`.
- i18n: 9 locale files + `LanguageSelectorScreen`.
- Mobile theme (violet) — **see inconsistency PRD §5.2**.

## 7. Go-To-Market Readiness Checklist & Next Steps for Claude Code

### 7.1 Prioritized execution plan
**Phase 0 — Repo & decisions (day 1)**
1. `git init`; pnpm workspace + Turborepo; Node LTS pinned (`.nvmrc`), TypeScript strict, ESLint + Prettier, Husky + lint-staged, Conventional Commits.
2. Add `legacy/appointly-admin.html`, unzip the prior backend into `legacy/backend-v1/` (read-only reference, excluded from builds). Add `docs/PRD.md`, this `CLAUDE.md`.
3. Get answers to §7.3 questions 1–6 before schema/billing work.

**Phase 1 — Foundation**
4. Supabase project(s): `dev`, `staging`, `prod`. Consolidate migrations 001–005 into a clean baseline; fix PRD §4.1 issues; add `006` (PRD §4.3). Enable RLS on **every** table. Seed script with "Mike's Luxury" demo (Devon K., Marcus B., Aisha M.).
5. Generate DB types; create `packages/availability` (§6.1 port) + unit tests (cases listed in §6.1) + property tests (no overlap, all starts within hours).
6. `packages/ui-tokens` (§6.6, light + dark) emitted to CSS vars, Tailwind preset, and RN theme.
7. Auth: Supabase Auth, email verification, password reset, rate limiting, optional MFA for owners.

**Phase 2 — Core product (parity with prototype)**
8. Web admin: Dashboard, Appointments (pending/confirmed/done/no-show/declined), New/Edit booking modal with availability-aware time picker, Calendar (staff-name chips, same-slot grouping, pending dashed, closed shading), Clients, Staff, Services, Settings → Business Hours (per-day, special days, slot 15/30/45/60), Billing, Legal pages.
9. Staff portal (web `/staff` and mobile): Requests, Appointments, Hours & time off, Services, Profile; photo upload to Storage (resize client-side, size/type validation, signed URLs).
10. Invitations: create → email via Resend → `/join/<token>` → Supabase signup/login → create staff profile. Revoke/expire/resend. Remove access.
11. Request routing + decisions + owner override ("Decide myself"), Realtime updates, notices feed.
12. Show-up flow (client prompt at start+5 min; server push fallback), reliability counters, badges (red at ≥2 no-shows — confirm), client detail panel.
13. Public booking page + widget + confirm page using the shared availability function; server revalidation; `EXCLUDE` constraint conflict → friendly "That time was just taken" error.
14. Notifications: email (always), push (Expo), SMS (opt-in gate), 24 h reminders cron, trial-expiry cron.

**Phase 3 — Monetization & compliance**
15. Stripe: products/prices per decision, Checkout/Portal, webhook (signature verified, idempotent), `subscription_status` state machine (trialing → active/past_due/canceled/restricted → read-only mode), seat handling if per-seat.
16. Legal: replace AI-drafted Terms/Privacy/Cancellation with lawyer-reviewed copy matching final pricing; cookie banner if analytics added; CASL consent capture for customer messaging; PIPEDA data export/delete tooling (CSV export 90 days post-cancel; 2-year appointment retention) ; DPA list (Stripe, Supabase, Resend, Twilio, Expo).
17. Security hardening: RLS tests (pgTAP) for owner/staff/public/cross-tenant, input validation (zod) on every route, rate limits (existing `rateLimiter.js` as reference), CSRF/CORS config, secrets in env managers, audit log for admin actions, dependency scanning (Dependabot), pen-test checklist (the prototype was pen/load tested informally — redo on real stack with k6 + OWASP ZAP).
18. Accessibility pass (WCAG 2.1 AA: ✓/✕ buttons have aria-labels—keep; focus management in modals; colour contrast of gold on paper), RTL for Arabic, responsive checks at 400 px.

**Phase 4 — Ship**
19. CI/CD: GitHub Actions (typecheck, lint, unit, e2e Playwright incl. staff invite→accept→show-up flow, migration dry-run) → Vercel (web), Railway (API/cron), EAS (mobile; TestFlight + Play internal), env promotion, DB backup/PITR on prod.
20. Observability & analytics: Sentry, uptime checks, product analytics events (signup, first service, first staff invite, first booking, trial→paid), dashboards/alerts.
21. Marketing site + SEO + OG images + `/book/<slug>` SEO; status page; support inbox (support@, billing@, privacy@, legal@); onboarding checklist in-app; seed docs/help center.
22. Beta with 3–5 real barbershops (Mike's Luxury first) → fix → public launch; app store assets/privacy labels.

### 7.2 Definition of done for launch
- All Phase 2 flows pass e2e; cross-tenant RLS tests green; no double-booking possible under concurrent requests (test with parallel inserts); billing webhooks idempotent; email deliverability (SPF/DKIM/DMARC) verified; backups tested; legal pages reviewed; mobile builds approved by stores.

### 7.3 Unresolved questions you must decide before/while building
1. **Pricing/trial**: DECIDED — CAD; owner $1/day + $0.50/day per listed staff; billed 1st of month; seat changes next billing date; 14-day trial. Remaining details in PRD §1.6.
2. **Staff auth & invites**: Supabase email/password + magic link? Allow staff to join without email (SMS/WhatsApp)? Can one person work at multiple businesses?
3. **Booking model**: approve computed availability + exclusion constraint instead of pre-generated `time_slots`.
4. **Pending holds**: should pending requests soft-reserve time? Auto-expire/escalate when staff doesn't respond (how many hours)?
5. **Decision authority**: assigned staff only + owner override — confirm; may staff cancel an accepted booking? Reschedule flows?
6. **Reliability policy**: per-business vs network-wide scoring; late-cancel threshold (`hours_notice` default 24 in schema); badge thresholds; auto-block or deposit rules for repeat no-shows; customer notification when flagged.
7. **Brand/visual**: unify on gold/ink (admin+web) vs violet (current mobile).
8. **Mobile scope**: single Expo app with owner/staff roles? Customers on web only?
9. **Languages**: launch locales (en + which?), web/admin i18n, RTL on web.
10. **Time zones/DST & multi-location**; Sunday and non-Mon–Sat calendar.
11. **SMS economics** (Twilio cost pass-through, per-business enable) and country coverage.
12. **Data residency** (Canada region for Supabase?) given PIPEDA/GDPR claims in the Privacy text.
13. **Legal entity & contacts** (Appointly Inc.? registered in Ontario? real addresses/mailboxes) and whether to keep stated security claims (AES-256, SOC 2-aligned practices, "regular penetration testing") — **they are claims in the draft policy and must be true before publishing**.
14. **Staff-visible scope**: can staff see all bookings/clients or only their own? (Prototype: own only; admin sees all.)
15. **Domain & hosting accounts**: `appointly.com`/`api.appointly.com` ownership, Vercel/Railway/Supabase/Stripe/Resend/Twilio/Expo accounts.

### 7.4 Known gaps in this handoff (honest list)
- The prototype file is ~3,640 lines; only the load-bearing modules are quoted here. **Use the file itself for everything else** (calendar grid, modals, settings UI, legal text, enhancePendingRows, service/staff CRUD).
- Details from the very early part of the conversation (before the context summary) are reconstructed from my summary, not re-read line by line; the list of default services (`PORTAL_SERVICES`) and staff colours (`SP_COLOURS`) lives in the file.
- The prior backend's code was **not re-audited** for this handoff; only its schema, README, API docs and theme were re-read.
- The full multi-account staff flow (real staff login + shared writes) was **never tested end-to-end** in the prototype — treat it as unverified logic.
