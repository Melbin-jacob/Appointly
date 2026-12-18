import { z } from 'zod';

import { isValidTimeZone } from '../time';

export const uuidSchema = z.uuid();
export const isoDateTimeSchema = z.iso.datetime({ offset: true });
export const calendarDateSchema = z.iso.date();

export const timezoneSchema = z
  .string()
  .min(1)
  .max(64)
  .refine(isValidTimeZone, { error: 'Unknown time zone' });

/** Business username / booking slug: 3–40 chars, lowercase letters, digits and single hyphens. */
export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(40)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { error: 'Use lowercase letters, numbers and hyphens' });

export const phoneSchema = z
  .string()
  .trim()
  .max(32)
  .regex(/^\+?[0-9 ()\-.]{7,32}$/, { error: 'Enter a valid phone number' });

export const emailSchema = z.email().trim().toLowerCase().max(254);

/** Passwords: Supabase enforces its own policy too; we require length + mixed character classes. */
export const passwordSchema = z
  .string()
  .min(10, { error: 'Use at least 10 characters' })
  .max(128)
  .refine((v) => /[a-z]/i.test(v) && /\d/.test(v), { error: 'Use letters and numbers' });

// ── Building blocks for resource schemas (ARCHITECTURE §2) ─────────────────────────────────────────
/** Minutes after midnight in the business time zone; 1440 = end of day (closing time only). */
export const minuteOfDaySchema = z.number().int().min(0).max(1440);
/** 0 = Monday … 6 = Sunday. */
export const weekdaySchema = z.number().int().min(0).max(6);
export const slotMinutesSchema = z.union([z.literal(15), z.literal(30), z.literal(45), z.literal(60)]);
export const currencySchema = z.string().regex(/^[A-Z]{3}$/, { error: 'Use a 3-letter currency code' });
export const moneySchema = z.number().min(0).max(99_999_999.99).multipleOf(0.01);
export const hexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, { error: 'Use a colour like #B8862B' });
export const personNameSchema = z.string().trim().min(1).max(100);
export const httpsUrlSchema = z.url({ protocol: /^https$/ }).max(500);

/** Optional free text: trims, and turns "" into undefined so clearing a field is explicit (null). */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

/** Cursor pagination (ARCHITECTURE §2): `?limit=50&cursor=<id>` → `{ items, nextCursor }`. */
export const paginationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().max(200).optional(),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export const page = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), nextCursor: z.string().nullable() });
export const list = <T extends z.ZodType>(item: T) => z.object({ items: z.array(item) });

/** Signed upload (logo / staff photo). */
export const IMAGE_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const uploadRequestSchema = z.object({
  contentType: z.enum(IMAGE_CONTENT_TYPES),
  size: z.number().int().min(1).max(MAX_IMAGE_BYTES),
});
export type UploadRequest = z.infer<typeof uploadRequestSchema>;
export const uploadResponseSchema = z.object({ uploadUrl: z.url(), token: z.string(), publicUrl: z.url() });
export type UploadResponse = z.infer<typeof uploadResponseSchema>;
