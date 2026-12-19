import { z } from 'zod';

import { MAX_SPECIAL_DAYS } from '../constants';
import { subscriptionStatusSchema } from './auth';
import {
  calendarDateSchema,
  currencySchema,
  httpsUrlSchema,
  list,
  minuteOfDaySchema,
  moneySchema,
  optionalText,
  phoneSchema,
  slotMinutesSchema,
  timezoneSchema,
  uuidSchema,
  weekdaySchema,
} from './common';

// ── GET/PATCH /business ────────────────────────────────────────────────────────────────────────────
export const businessProfileSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  slug: z.string(),
  address: z.string(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  logoUrl: z.string().nullable(),
  description: z.string().nullable(),
  googleMapsLink: z.string().nullable(),
  showPricingTab: z.boolean(),
  pricingInfo: z.string().nullable(),
  timezone: z.string(),
  slotMinutes: z.number().int(),
  currency: z.string(),
  rating: z.object({ average: z.number(), count: z.number().int() }),
  subscriptionStatus: subscriptionStatusSchema,
  trialEndsAt: z.string(),
  smsEnabled: z.boolean(),
});
export type BusinessProfile = z.infer<typeof businessProfileSchema>;
export const businessResponseSchema = z.object({ business: businessProfileSchema });

/** Owner-editable profile fields only; billing/SMS/ownership are server-managed (column grants). */
export const updateBusinessSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    address: z.string().trim().min(3).max(200),
    phone: phoneSchema.nullable(),
    description: optionalText(2000),
    googleMapsLink: httpsUrlSchema.nullable(),
    /** Must be a URL returned by POST /business/logo-upload (checked server-side). */
    logoUrl: z.url().max(500).nullable(),
    showPricingTab: z.boolean(),
    pricingInfo: optionalText(4000),
    timezone: timezoneSchema,
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { error: 'Nothing to update' });
export type UpdateBusinessInput = z.infer<typeof updateBusinessSchema>;

/**
 * Settings → business profile form (web + mobile). Inputs stay strings; `toBusinessUpdate` maps blanks to
 * null for PATCH /business. Logo is saved separately (upload, then PATCH `logoUrl`).
 */
export const businessProfileFormSchema = z.object({
  name: z.string().trim().min(2).max(80),
  address: z.string().trim().min(3).max(200),
  phone: z.union([z.literal(''), phoneSchema]),
  description: z.string().trim().max(2000),
  googleMapsLink: z.union([z.literal(''), httpsUrlSchema]),
  showPricingTab: z.boolean(),
  pricingInfo: z.string().trim().max(4000),
  timezone: timezoneSchema,
});
export type BusinessProfileFormValues = z.input<typeof businessProfileFormSchema>;
export type BusinessProfileFormOutput = z.output<typeof businessProfileFormSchema>;

export function toBusinessUpdate(v: BusinessProfileFormOutput): UpdateBusinessInput {
  const blank = (s: string) => (s.trim() === '' ? null : s.trim());
  return {
    name: v.name,
    address: v.address,
    phone: blank(v.phone),
    description: blank(v.description),
    googleMapsLink: blank(v.googleMapsLink),
    showPricingTab: v.showPricingTab,
    pricingInfo: blank(v.pricingInfo),
    timezone: v.timezone,
  };
}

// ── GET/PUT /business/hours ────────────────────────────────────────────────────────────────────────
export const businessDayHoursSchema = z
  .object({
    weekday: weekdaySchema,
    isOpen: z.boolean(),
    openMin: minuteOfDaySchema,
    closeMin: minuteOfDaySchema,
  })
  .refine((d) => d.openMin < d.closeMin, {
    error: 'Opening time must be before closing time',
    path: ['closeMin'],
  });
export type BusinessDayHours = z.infer<typeof businessDayHoursSchema>;

export const businessHoursSchema = z.object({
  slotMinutes: slotMinutesSchema,
  weekdays: z
    .array(businessDayHoursSchema)
    .length(7)
    .refine((days) => new Set(days.map((d) => d.weekday)).size === 7, { error: 'One entry per weekday' }),
});
export type BusinessHours = z.infer<typeof businessHoursSchema>;

// ── /business/special-days ─────────────────────────────────────────────────────────────────────────
export const specialDaySchema = z
  .object({
    day: calendarDateSchema,
    isClosed: z.boolean(),
    openMin: minuteOfDaySchema.nullable(),
    closeMin: minuteOfDaySchema.nullable(),
    note: z.string().trim().max(120).nullable(),
  })
  .refine((d) => d.isClosed || (d.openMin !== null && d.closeMin !== null && d.openMin < d.closeMin), {
    error: 'Set opening and closing times, or mark the day closed',
    path: ['closeMin'],
  });
export type SpecialDay = z.infer<typeof specialDaySchema>;

/** Settings → special day form: note is a plain string; times are ignored when the day is closed. */
export const specialDayFormSchema = z
  .object({
    day: calendarDateSchema,
    isClosed: z.boolean(),
    // A cleared <input type="time"> gives NaN; the refine below reports it unless the day is closed.
    openMin: z.union([z.number(), z.nan()]),
    closeMin: z.union([z.number(), z.nan()]),
    note: z.string().trim().max(120),
  })
  .refine(
    (d) =>
      d.isClosed ||
      (minuteOfDaySchema.safeParse(d.openMin).success &&
        minuteOfDaySchema.safeParse(d.closeMin).success &&
        d.openMin < d.closeMin),
    { error: 'Set opening and closing times, or mark the day closed', path: ['closeMin'] },
  );
export type SpecialDayForm = z.infer<typeof specialDayFormSchema>;

export function toSpecialDay(v: SpecialDayForm): SpecialDay {
  return {
    day: v.day,
    isClosed: v.isClosed,
    openMin: v.isClosed ? null : v.openMin,
    closeMin: v.isClosed ? null : v.closeMin,
    note: v.note === '' ? null : v.note,
  };
}
export const specialDaysResponseSchema = z.object({ items: z.array(specialDaySchema).max(MAX_SPECIAL_DAYS) });

// ── /business/cancellation-policy ──────────────────────────────────────────────────────────────────
export const cancellationPolicySchema = z.object({
  hoursNotice: z.number().int().min(0).max(336),
  feeType: z.enum(['none', 'fixed', 'percentage']),
  feeAmount: moneySchema.nullable(),
  depositRequired: z.boolean(),
  depositAmount: moneySchema.nullable(),
  depositType: z.enum(['fixed', 'percentage']),
  policyText: z.string().trim().max(4000).nullable(),
});
export type CancellationPolicy = z.infer<typeof cancellationPolicySchema>;
/**
 * Settings → cancellation policy form. Edits notice, the stated fee and the text; deposit fields are kept as
 * stored (deposit rules are an open decision, DECISIONS "Still open"). Nothing here is charged by the app.
 */
export const policyFormSchema = z
  .object({
    hoursNotice: z.number().int().min(0).max(336),
    feeType: z.enum(['none', 'fixed', 'percentage']),
    feeAmount: z
      .string()
      .trim()
      .refine((v) => v === '' || /^\d{1,8}(\.\d{1,2})?$/.test(v), {
        error: 'Use an amount like 20 or 20.50',
      }),
    policyText: z.string().trim().max(4000),
  })
  .refine((v) => v.feeType === 'none' || v.feeAmount !== '', { error: 'Enter the fee', path: ['feeAmount'] })
  .refine((v) => v.feeType !== 'percentage' || v.feeAmount === '' || Number(v.feeAmount) <= 100, {
    error: 'A percentage can be at most 100',
    path: ['feeAmount'],
  });
export type PolicyForm = z.infer<typeof policyFormSchema>;

export function toCancellationPolicy(v: PolicyForm, current: CancellationPolicy): CancellationPolicy {
  return {
    ...current,
    hoursNotice: v.hoursNotice,
    feeType: v.feeType,
    feeAmount: v.feeType === 'none' ? null : Number(v.feeAmount),
    policyText: v.policyText === '' ? null : v.policyText,
  };
}
export const cancellationPolicyResponseSchema = z.object({ policy: cancellationPolicySchema });

// ── /services ──────────────────────────────────────────────────────────────────────────────────────
export const STAFF_MODES = ['any', 'selected'] as const;
export const serviceSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  description: z.string().nullable(),
  durationMins: z.number().int(),
  bufferMins: z.number().int(),
  price: z.number().nullable(),
  currency: z.string(),
  category: z.string().nullable(),
  icon: z.string().nullable(),
  staffMode: z.enum(STAFF_MODES),
  staffIds: z.array(uuidSchema),
  isActive: z.boolean(),
  displayOrder: z.number().int(),
});
export type Service = z.infer<typeof serviceSchema>;

const serviceFields = {
  name: z.string().trim().min(1).max(80),
  description: optionalText(1000),
  durationMins: z.number().int().min(5).max(600),
  bufferMins: z.number().int().min(0).max(120),
  price: moneySchema.nullable(),
  currency: currencySchema,
  category: optionalText(60),
  icon: optionalText(16),
  staffMode: z.enum(STAFF_MODES),
  staffIds: z.array(uuidSchema).max(200),
  isActive: z.boolean(),
  displayOrder: z.number().int().min(0).max(10_000),
};
export const createServiceSchema = z
  .object(serviceFields)
  .partial({
    description: true,
    bufferMins: true,
    currency: true,
    category: true,
    icon: true,
    staffIds: true,
    isActive: true,
    displayOrder: true,
    price: true,
  })
  .refine((s) => s.staffMode === 'any' || (s.staffIds?.length ?? 0) > 0, {
    error: 'Pick at least one staff member',
    path: ['staffIds'],
  });
export type CreateServiceInput = z.infer<typeof createServiceSchema>;
export const updateServiceSchema = z
  .object(serviceFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, { error: 'Nothing to update' });
export type UpdateServiceInput = z.infer<typeof updateServiceSchema>;

/**
 * Owner add/edit service form (web + mobile). Text inputs stay strings; `price` is the typed text ("" = no
 * price shown). `toServiceInput` gives the body for POST /services and PATCH /services/:id.
 */
export const serviceFormSchema = z
  .object({
    name: serviceFields.name,
    description: z.string().trim().max(1000),
    durationMins: serviceFields.durationMins,
    bufferMins: serviceFields.bufferMins,
    price: z
      .string()
      .trim()
      .refine((v) => v === '' || /^\d{1,8}(\.\d{1,2})?$/.test(v), { error: 'Use a price like 35 or 35.50' }),
    category: z.string().trim().max(60),
    icon: z.string().trim().max(16),
    staffMode: z.enum(STAFF_MODES),
    staffIds: z.array(uuidSchema).max(200),
  })
  .refine((s) => s.staffMode === 'any' || s.staffIds.length > 0, {
    error: 'Pick at least one team member',
    path: ['staffIds'],
  });
export type ServiceFormValues = z.input<typeof serviceFormSchema>;
export type ServiceFormOutput = z.output<typeof serviceFormSchema>;

export function toServiceInput(v: ServiceFormOutput) {
  const blank = (s: string) => (s === '' ? null : s);
  return {
    name: v.name,
    description: blank(v.description),
    durationMins: v.durationMins,
    bufferMins: v.bufferMins,
    price: v.price === '' ? null : Number(v.price),
    category: blank(v.category),
    icon: blank(v.icon),
    staffMode: v.staffMode,
    // "Any" leaves the stored list alone (staff self-service writes it too); it only counts for "selected".
    ...(v.staffMode === 'selected' ? { staffIds: v.staffIds } : {}),
  } satisfies CreateServiceInput & UpdateServiceInput;
}

export const serviceResponseSchema = z.object({ service: serviceSchema });
export const servicesResponseSchema = list(serviceSchema);
