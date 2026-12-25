import { z } from 'zod';

import { validationCopy as V } from '../copy/validation';
import { appointmentStatusSchema } from './appointments';
import { subscriptionStatusSchema } from './auth';
import { calendarDateSchema, list, optionalText, page, paginationQuerySchema, uuidSchema } from './common';

// ── GET /calendar?weekStart ────────────────────────────────────────────────────────────────────────
export const calendarQuerySchema = z.object({ weekStart: calendarDateSchema });
export const calendarResponseSchema = z.object({
  days: z.array(
    z.object({
      date: z.string(),
      hours: z.object({
        isOpen: z.boolean(),
        openMin: z.number().int(),
        closeMin: z.number().int(),
        note: z.string().nullable(),
      }),
      bookings: z.array(
        z.object({
          id: uuidSchema,
          staffId: uuidSchema,
          staffName: z.string(),
          color: z.string().nullable(),
          clientName: z.string(),
          serviceName: z.string(),
          start: z.string(),
          end: z.string(),
          status: appointmentStatusSchema,
        }),
      ),
    }),
  ),
});
export type CalendarResponse = z.infer<typeof calendarResponseSchema>;

// ── GET /calendar/month?month=YYYY-MM ──────────────────────────────────────────────────────────────
/** Mini month calendar: booking counts per business-local date (pending/accepted/completed). */
export const calendarMonthQuerySchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, { error: V.monthFormat }),
});
export const calendarMonthResponseSchema = z.object({
  days: z.array(z.object({ date: z.string(), total: z.number().int(), pending: z.number().int() })),
});
export type CalendarMonthResponse = z.infer<typeof calendarMonthResponseSchema>;

// ── GET /analytics/summary ─────────────────────────────────────────────────────────────────────────
export const analyticsQuerySchema = z
  .object({ from: calendarDateSchema, to: calendarDateSchema })
  .refine((v) => v.to >= v.from, { error: V.checkDates, path: ['to'] });
export const analyticsSummarySchema = z.object({
  from: z.string(),
  to: z.string(),
  counts: z.record(appointmentStatusSchema, z.number().int()),
  revenue: z.object({ amount: z.number(), currency: z.string() }),
  noShowRate: z.number().int().min(0).max(100),
  busiest: z.array(z.object({ weekday: z.number().int(), hour: z.number().int(), count: z.number().int() })),
  byStaff: z.array(z.object({ staffId: uuidSchema, completed: z.number().int(), noShows: z.number().int() })),
});
export type AnalyticsSummary = z.infer<typeof analyticsSummarySchema>;

// ── Notifications & devices ────────────────────────────────────────────────────────────────────────
export const notificationSchema = z.object({
  id: uuidSchema,
  kind: z.string(),
  title: z.string(),
  body: z.string(),
  appointmentId: uuidSchema.nullable(),
  isRead: z.boolean(),
  createdAt: z.string(),
});
export type Notification = z.infer<typeof notificationSchema>;
export const notificationsPageSchema = page(notificationSchema);
export const notificationsQuerySchema = paginationQuerySchema.extend({
  unreadOnly: z.stringbool().optional(),
});
export type NotificationsQuery = z.infer<typeof notificationsQuerySchema>;

export const expoPushTokenSchema = z
  .string()
  .max(200)
  .regex(/^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$/, { error: V.invalidPushToken });
export const registerDeviceSchema = z.object({
  expoToken: expoPushTokenSchema,
  platform: z.enum(['ios', 'android']),
});

// ── Billing (Phase 5) ──────────────────────────────────────────────────────────────────────────────
export const billingStatusSchema = z.object({
  status: subscriptionStatusSchema,
  trialEndsAt: z.string(),
  plan: z.string().nullable(),
  seats: z.number().int(),
  currentPeriodEnd: z.string().nullable(),
});
export const checkoutSchema = z.object({
  priceKey: z.enum(['owner_monthly']),
  seats: z.number().int().min(0).max(200).optional(),
});
export const redirectUrlSchema = z.object({ url: z.url() });

// ── Platform admin ─────────────────────────────────────────────────────────────────────────────────
export const platformBusinessSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  slug: z.string(),
  subscriptionStatus: subscriptionStatusSchema,
  smsEnabled: z.boolean(),
  createdAt: z.string(),
});
export const platformBusinessesResponseSchema = list(platformBusinessSchema);
export const setSmsSchema = z.object({ enabled: z.boolean(), note: optionalText(500) });
