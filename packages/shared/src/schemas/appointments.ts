import { z } from 'zod';

import {
  calendarDateSchema,
  emailSchema,
  isoDateTimeSchema,
  optionalText,
  page,
  paginationQuerySchema,
  personNameSchema,
  phoneSchema,
  uuidSchema,
} from './common';

// ── Reliability (per business, keyed by customer id) ──────────────────────────────────────────────
/** Red badge at ≥2 no-shows (PRD §2.6); amber for any other recorded no-show or late cancel. */
export const RED_BADGE_NO_SHOWS = 2;
export const RELIABILITY_BADGES = ['none', 'warn', 'red'] as const;
export type ReliabilityBadge = (typeof RELIABILITY_BADGES)[number];

export function reliabilityBadge(r: { noShows: number; lateCancels: number }): ReliabilityBadge {
  if (r.noShows >= RED_BADGE_NO_SHOWS) return 'red';
  if (r.noShows > 0 || r.lateCancels > 0) return 'warn';
  return 'none';
}

export const reliabilitySchema = z.object({
  total: z.number().int(),
  noShows: z.number().int(),
  lateCancels: z.number().int(),
  noShowRate: z.number().int().min(0).max(100),
  lastVisit: z.string().nullable(),
  badge: z.enum(RELIABILITY_BADGES),
});
export type Reliability = z.infer<typeof reliabilitySchema>;

// ── Appointment ────────────────────────────────────────────────────────────────────────────────────
export const APPOINTMENT_STATUSES = [
  'pending',
  'accepted',
  'declined',
  'cancelled',
  'expired',
  'completed',
  'no_show',
] as const;
export const appointmentStatusSchema = z.enum(APPOINTMENT_STATUSES);
export type AppointmentStatus = z.infer<typeof appointmentStatusSchema>;
/** Statuses that hold the slot (D-02, EXCLUDE constraint). */
export const BLOCKING_STATUSES: readonly AppointmentStatus[] = ['pending', 'accepted', 'completed'];
export const APPOINTMENT_SOURCES = ['public', 'admin', 'staff'] as const;

export const appointmentClientSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  reliability: reliabilitySchema,
});

export const appointmentSchema = z.object({
  id: uuidSchema,
  status: appointmentStatusSchema,
  source: z.enum(APPOINTMENT_SOURCES),
  start: z.string(),
  end: z.string(),
  staffId: uuidSchema,
  serviceId: uuidSchema,
  client: appointmentClientSchema,
  note: z.string().nullable(),
  ownerNote: z.string().nullable(),
  holdExpiresAt: z.string().nullable(),
  escalatedAt: z.string().nullable(),
  decidedAt: z.string().nullable(),
  decisionNote: z.string().nullable(),
  showUpAt: z.string().nullable(),
  cancelledAt: z.string().nullable(),
  cancelReason: z.string().nullable(),
  lateCancel: z.boolean(),
  createdAt: z.string(),
});
export type Appointment = z.infer<typeof appointmentSchema>;
export const appointmentResponseSchema = z.object({ appointment: appointmentSchema });
export const appointmentsPageSchema = page(appointmentSchema);

export const listAppointmentsQuerySchema = paginationQuerySchema.extend({
  status: z
    .union([appointmentStatusSchema, z.array(appointmentStatusSchema)])
    .transform((v) => (Array.isArray(v) ? v : [v]))
    .optional(),
  staffId: uuidSchema.optional(),
  from: isoDateTimeSchema.optional(),
  to: isoDateTimeSchema.optional(),
  /** By start time; `desc` for history lists (newest first). The cursor continues in the same order. */
  order: z.enum(['asc', 'desc']).default('asc'),
});
export type ListAppointmentsQuery = z.infer<typeof listAppointmentsQuerySchema>;

export const customerInputSchema = z.object({
  name: personNameSchema,
  phone: phoneSchema.optional(),
  email: emailSchema.optional(),
});
export type CustomerInput = z.infer<typeof customerInputSchema>;

/** POST /appointments (owner). Either an existing customer or a new one. */
export const createAppointmentSchema = z
  .object({
    customerId: uuidSchema.optional(),
    customer: customerInputSchema.optional(),
    staffId: uuidSchema,
    serviceId: uuidSchema,
    start: isoDateTimeSchema,
    status: z.enum(['pending', 'accepted']).default('accepted'),
    note: optionalText(1000),
  })
  .refine((v) => (v.customerId === undefined) !== (v.customer === undefined), {
    error: 'Choose an existing client or enter a new one',
    path: ['customer'],
  });
export type CreateAppointmentInput = z.infer<typeof createAppointmentSchema>;

/** PATCH /appointments/:id — reschedule / reassign. Re-validated server-side. */
export const updateAppointmentSchema = z
  .object({ start: isoDateTimeSchema, staffId: uuidSchema, serviceId: uuidSchema, note: optionalText(1000) })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { error: 'Nothing to update' });
export type UpdateAppointmentInput = z.infer<typeof updateAppointmentSchema>;

/**
 * The New / Edit booking form (web modal, mobile screen). Plain strings so inputs bind directly; `start` is an
 * ISO instant picked from the availability list. Convert with `toCreateAppointment` / `toUpdateAppointment`;
 * the API re-validates with its own schemas.
 */
export const bookingFormSchema = z
  .object({
    clientMode: z.enum(['existing', 'new']),
    customerId: z.string(),
    name: z.string().trim().max(100),
    phone: z.string().trim(),
    email: z.string().trim(),
    serviceId: uuidSchema,
    staffId: uuidSchema,
    date: calendarDateSchema,
    start: z.string(),
    note: z.string().trim().max(1000),
  })
  .superRefine((v, ctx) => {
    if (v.clientMode === 'existing' && !uuidSchema.safeParse(v.customerId).success) {
      ctx.addIssue({ code: 'custom', path: ['customerId'], message: 'Choose a client' });
    }
    if (v.clientMode === 'new') {
      if (!v.name) ctx.addIssue({ code: 'custom', path: ['name'], message: "Enter the client's name" });
      if (v.phone && !phoneSchema.safeParse(v.phone).success) {
        ctx.addIssue({ code: 'custom', path: ['phone'], message: 'Enter a valid phone number' });
      }
      if (v.email && !emailSchema.safeParse(v.email).success) {
        ctx.addIssue({ code: 'custom', path: ['email'], message: 'Enter a valid email address' });
      }
    }
    if (!isoDateTimeSchema.safeParse(v.start).success) {
      ctx.addIssue({ code: 'custom', path: ['start'], message: 'Pick a time' });
    }
  });
export type BookingForm = z.infer<typeof bookingFormSchema>;

/** New booking by the owner: confirmed straight away (the owner is the one deciding). */
export function toCreateAppointment(v: BookingForm): CreateAppointmentInput {
  return {
    ...(v.clientMode === 'existing'
      ? { customerId: v.customerId }
      : {
          customer: {
            name: v.name,
            ...(v.phone ? { phone: v.phone } : {}),
            ...(v.email ? { email: v.email } : {}),
          },
        }),
    staffId: v.staffId,
    serviceId: v.serviceId,
    start: v.start,
    status: 'accepted',
    ...(v.note ? { note: v.note } : {}),
  };
}

/** Only what changed (null clears the note); `null` when nothing did. */
export function toUpdateAppointment(
  v: BookingForm,
  current: Pick<Appointment, 'start' | 'staffId' | 'serviceId' | 'note'>,
): UpdateAppointmentInput | null {
  const patch: { start?: string; staffId?: string; serviceId?: string; note?: string | null } = {};
  if (Date.parse(v.start) !== Date.parse(current.start)) patch.start = v.start;
  if (v.staffId !== current.staffId) patch.staffId = v.staffId;
  if (v.serviceId !== current.serviceId) patch.serviceId = v.serviceId;
  if (v.note !== (current.note ?? '')) patch.note = v.note || null;
  return Object.keys(patch).length ? patch : null;
}

export const decisionSchema = z.object({ accepted: z.boolean(), note: optionalText(500) });
export type DecisionInput = z.infer<typeof decisionSchema>;

export const cancelAppointmentSchema = z.object({
  reason: optionalText(500),
  lateCancel: z.boolean().optional(),
});
export type CancelAppointmentInput = z.infer<typeof cancelAppointmentSchema>;

export const showUpSchema = z.object({ showed: z.boolean() });
export type ShowUpInput = z.infer<typeof showUpSchema>;
export const showUpResponseSchema = z.object({
  appointment: appointmentSchema,
  reliability: reliabilitySchema,
});

/** GET /appointments/pending/mine — requests addressed to the caller, with an availability warning. */
export const pendingRequestSchema = appointmentSchema.extend({ availabilityWarning: z.string().nullable() });
export type PendingRequest = z.infer<typeof pendingRequestSchema>;
export const pendingMineResponseSchema = z.object({ items: z.array(pendingRequestSchema) });

/** GET /appointments/showup-due */
export const showUpDueSchema = z.object({ id: uuidSchema, clientName: z.string(), startsAt: z.string() });
export type ShowUpDue = z.infer<typeof showUpDueSchema>;
export const showUpDueResponseSchema = z.object({ items: z.array(showUpDueSchema) });

// ── Clients ────────────────────────────────────────────────────────────────────────────────────────
export const clientListItemSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  tags: z.array(z.string()),
  isBlocked: z.boolean(),
  reliability: reliabilitySchema,
});
export type ClientListItem = z.infer<typeof clientListItemSchema>;
export const clientsPageSchema = page(clientListItemSchema);
export const listClientsQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(100).optional(),
});

export const clientNoteSchema = z.object({
  id: uuidSchema,
  note: z.string(),
  createdAt: z.string(),
  createdBy: uuidSchema.nullable(),
});
export const clientDetailSchema = clientListItemSchema.extend({
  notes: z.array(clientNoteSchema),
  recent: z.array(appointmentSchema.omit({ client: true })),
  blockedReason: z.string().nullable(),
});
export type ClientDetail = z.infer<typeof clientDetailSchema>;
export const clientDetailResponseSchema = z.object({ client: clientDetailSchema });

export type ClientNote = z.infer<typeof clientNoteSchema>;
export const addClientNoteSchema = z.object({ note: z.string().trim().min(1).max(2000) });
export const clientNoteResponseSchema = z.object({ note: clientNoteSchema });
export const clientTagSchema = z.string().trim().min(1).max(40);
export const setClientTagsSchema = z.object({ tags: z.array(clientTagSchema).max(20) });
export const clientTagsResponseSchema = z.object({ tags: z.array(z.string()) });
export const blockClientSchema = z.object({ reason: optionalText(500) });
