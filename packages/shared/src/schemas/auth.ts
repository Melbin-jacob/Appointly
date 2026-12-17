import { z } from 'zod';

import { MEMBER_ROLES, SUBSCRIPTION_STATUSES } from '../constants';
import {
  emailSchema,
  passwordSchema,
  phoneSchema,
  timezoneSchema,
  usernameSchema,
  uuidSchema,
} from './common';

// ── Client-side auth forms (Supabase Auth SDK) ──────────────────────────────
export const signUpSchema = z.object({ email: emailSchema, password: passwordSchema });
export type SignUpInput = z.infer<typeof signUpSchema>;

export const signInSchema = z.object({ email: emailSchema, password: z.string().min(1).max(128) });
export type SignInInput = z.infer<typeof signInSchema>;

export const requestPasswordResetSchema = z.object({ email: emailSchema });
export type RequestPasswordResetInput = z.infer<typeof requestPasswordResetSchema>;

export const updatePasswordSchema = z.object({ password: passwordSchema });
export type UpdatePasswordInput = z.infer<typeof updatePasswordSchema>;

// ── POST /auth/register-business ───────────────────────────────────────────
export const registerBusinessSchema = z.object({
  businessName: z.string().trim().min(2).max(80),
  username: usernameSchema,
  address: z.string().trim().min(3).max(200),
  phone: phoneSchema.optional(),
  timezone: timezoneSchema,
});
export type RegisterBusinessInput = z.infer<typeof registerBusinessSchema>;

export const subscriptionStatusSchema = z.enum(SUBSCRIPTION_STATUSES);
export const memberRoleSchema = z.enum(MEMBER_ROLES);

export const businessSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  username: z.string(),
  slug: z.string(),
  address: z.string(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  timezone: z.string(),
  slotMinutes: z.number().int(),
  subscriptionStatus: subscriptionStatusSchema,
  trialEndsAt: z.string().nullable(),
  createdAt: z.string(),
});
export type Business = z.infer<typeof businessSchema>;

export const registerBusinessResponseSchema = z.object({ business: businessSchema });
export type RegisterBusinessResponse = z.infer<typeof registerBusinessResponseSchema>;

// ── GET /me ─────────────────────────────────────────────────────────────────
export const membershipSchema = z.object({
  businessId: uuidSchema,
  businessName: z.string(),
  slug: z.string(),
  role: memberRoleSchema,
  staffId: uuidSchema.nullable(),
});
export type Membership = z.infer<typeof membershipSchema>;

export const meResponseSchema = z.object({
  userId: uuidSchema,
  email: z.string().nullable(),
  emailConfirmed: z.boolean(),
  isPlatformAdmin: z.boolean(),
  memberships: z.array(membershipSchema),
  activeBusiness: businessSchema.nullable(),
});
export type MeResponse = z.infer<typeof meResponseSchema>;
