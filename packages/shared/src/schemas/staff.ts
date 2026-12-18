import { z } from 'zod';

import {
  calendarDateSchema,
  emailSchema,
  hexColorSchema,
  list,
  minuteOfDaySchema,
  optionalText,
  phoneSchema,
  uuidSchema,
  weekdaySchema,
} from './common';

// ── Staff hours ────────────────────────────────────────────────────────────────────────────────────
export const staffDayHoursSchema = z
  .object({
    weekday: weekdaySchema,
    isWorking: z.boolean(),
    startMin: minuteOfDaySchema,
    endMin: minuteOfDaySchema,
  })
  .refine((d) => d.startMin < d.endMin, { error: 'Start must be before end', path: ['endMin'] });
export type StaffDayHours = z.infer<typeof staffDayHoursSchema>;

export const staffHoursSchema = z.object({
  weekdays: z
    .array(staffDayHoursSchema)
    .length(7)
    .refine((days) => new Set(days.map((d) => d.weekday)).size === 7, { error: 'One entry per weekday' }),
});
export type StaffHours = z.infer<typeof staffHoursSchema>;

// ── Staff ──────────────────────────────────────────────────────────────────────────────────────────
export const staffSchema = z.object({
  id: uuidSchema,
  displayName: z.string(),
  role: z.string().nullable(),
  bio: z.string().nullable(),
  photoUrl: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  color: z.string().nullable(),
  permissionLevel: z.number().int(),
  isActive: z.boolean(),
  hasLogin: z.boolean(),
  serviceIds: z.array(uuidSchema),
  schedule: z.array(staffDayHoursSchema),
});
export type Staff = z.infer<typeof staffSchema>;
export const staffResponseSchema = z.object({ staff: staffSchema });
export const staffListResponseSchema = list(staffSchema);

const profileFields = {
  displayName: z.string().trim().min(1).max(60),
  role: optionalText(60),
  bio: optionalText(1000),
  photoUrl: z.url().max(500).nullable(),
  email: emailSchema.nullable(),
  phone: phoneSchema.nullable(),
};

/** POST /staff — a listed staff member without a login (owner). */
export const createStaffSchema = z.object({
  displayName: profileFields.displayName,
  role: profileFields.role,
  color: hexColorSchema.optional(),
});
export type CreateStaffInput = z.infer<typeof createStaffSchema>;

/** PATCH /staff/:id — owner. */
export const updateStaffSchema = z
  .object({
    ...profileFields,
    color: hexColorSchema.nullable(),
    permissionLevel: z.number().int().min(1).max(5),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { error: 'Nothing to update' });
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;

/** PATCH /staff/me — profile only, never permission/business/user ids. `.strict()` rejects extra keys. */
export const updateMyStaffSchema = z
  .object(profileFields)
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, { error: 'Nothing to update' });
export type UpdateMyStaffInput = z.infer<typeof updateMyStaffSchema>;

// ── Time off / services ────────────────────────────────────────────────────────────────────────────
export const timeOffSchema = z.object({
  id: uuidSchema,
  fromDay: calendarDateSchema,
  toDay: calendarDateSchema,
  reason: z.string().nullable(),
});
export type TimeOff = z.infer<typeof timeOffSchema>;
export const createTimeOffSchema = z
  .object({ fromDay: calendarDateSchema, toDay: calendarDateSchema, reason: optionalText(200) })
  .refine((v) => v.toDay >= v.fromDay, {
    error: 'End date must be on or after the start date',
    path: ['toDay'],
  });
export type CreateTimeOffInput = z.infer<typeof createTimeOffSchema>;
export const timeOffResponseSchema = z.object({ item: timeOffSchema });
export const timeOffListResponseSchema = list(timeOffSchema);

export const staffServicesSchema = z.object({ serviceIds: z.array(uuidSchema).max(200) });
export type StaffServicesInput = z.infer<typeof staffServicesSchema>;

// ── Invites ────────────────────────────────────────────────────────────────────────────────────────
export const INVITE_STATUSES = ['pending', 'accepted', 'revoked', 'expired'] as const;
export const inviteSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  email: z.string(),
  role: z.string().nullable(),
  status: z.enum(INVITE_STATUSES),
  expiresAt: z.string(),
  createdAt: z.string(),
});
export type Invite = z.infer<typeof inviteSchema>;
export const invitesResponseSchema = list(inviteSchema);

export const createInviteSchema = z.object({
  name: z.string().trim().min(1).max(60),
  email: emailSchema,
  role: optionalText(60),
});
export type CreateInviteInput = z.infer<typeof createInviteSchema>;
export const createInviteResponseSchema = z.object({ id: uuidSchema, expiresAt: z.string(), link: z.url() });

/** Invite tokens are 32 random bytes, base64url (43 chars). */
export const inviteTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/, { error: 'Invalid invite link' });
export const inviteLookupSchema = z.object({ token: inviteTokenSchema });
export const inviteLookupResponseSchema = z.object({
  name: z.string(),
  email: z.string(),
  role: z.string().nullable(),
  businessName: z.string(),
});
export type InviteLookupResponse = z.infer<typeof inviteLookupResponseSchema>;

export const acceptInviteSchema = z.object({
  token: inviteTokenSchema,
  profile: z.object({
    displayName: profileFields.displayName,
    role: profileFields.role,
    photoUrl: profileFields.photoUrl.optional(),
  }),
  hours: staffHoursSchema.shape.weekdays,
});
export type AcceptInviteInput = z.infer<typeof acceptInviteSchema>;
