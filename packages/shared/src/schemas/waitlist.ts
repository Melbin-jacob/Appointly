import { z } from 'zod';

import { calendarDateSchema, isoDateTimeSchema, uuidSchema } from './common';

/** Waitlist (owner): customers who asked to hear about openings (`public.joinWaitlist`). */
export const WAITLIST_STATUSES = ['waiting', 'notified', 'booked', 'expired'] as const;
export const waitlistStatusSchema = z.enum(WAITLIST_STATUSES);
export type WaitlistStatus = z.infer<typeof waitlistStatusSchema>;

export const waitlistEntrySchema = z.object({
  id: uuidSchema,
  status: waitlistStatusSchema,
  dateFrom: calendarDateSchema,
  dateTo: calendarDateSchema.nullable(),
  preferredTime: z.string().nullable(),
  createdAt: isoDateTimeSchema,
  customer: z.object({
    id: uuidSchema,
    name: z.string(),
    email: z.string().nullable(),
    phone: z.string().nullable(),
  }),
  serviceId: uuidSchema.nullable(),
  serviceName: z.string().nullable(),
  staffId: uuidSchema.nullable(),
  staffName: z.string().nullable(),
});
export type WaitlistEntry = z.infer<typeof waitlistEntrySchema>;

/** `open` = still to deal with (waiting, contacted); `closed` = booked or removed. */
export const waitlistQuerySchema = z.object({ view: z.enum(['open', 'closed']).default('open') });
export type WaitlistQuery = z.infer<typeof waitlistQuerySchema>;
export const WAITLIST_VIEW_STATUSES: Record<WaitlistQuery['view'], readonly WaitlistStatus[]> = {
  open: ['waiting', 'notified'],
  closed: ['booked', 'expired'],
};

export const waitlistPageSchema = z.object({ items: z.array(waitlistEntrySchema) });
export type WaitlistPage = z.infer<typeof waitlistPageSchema>;

/** PATCH /waitlist/:id — owner marks an entry contacted (`notified`), booked or removed (`expired`). */
export const updateWaitlistSchema = z.object({ status: waitlistStatusSchema }).strict();
export type UpdateWaitlistInput = z.infer<typeof updateWaitlistSchema>;
export const waitlistEntryResponseSchema = z.object({ entry: waitlistEntrySchema });
