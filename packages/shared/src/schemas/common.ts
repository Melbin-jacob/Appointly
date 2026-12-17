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
