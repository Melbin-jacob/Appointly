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

/**
 * Owner add/edit form (web + mobile). Fields are plain strings so inputs stay controlled; `toStaffUpdate`
 * maps blanks to null for PATCH /staff/:id.
 */
export const staffFormSchema = z.object({
  displayName: profileFields.displayName,
  role: z.string().trim().max(60),
  email: z.union([z.literal(''), emailSchema]),
  phone: z.union([z.literal(''), phoneSchema]),
  bio: z.string().trim().max(1000),
  color: hexColorSchema,
});
export type StaffFormValues = z.input<typeof staffFormSchema>;
export type StaffFormOutput = z.output<typeof staffFormSchema>;

export function toStaffUpdate(v: StaffFormOutput): UpdateStaffInput {
  const blank = (s: string) => (s.trim() === '' ? null : s.trim());
  return {
    displayName: v.displayName,
    role: blank(v.role),
    email: blank(v.email),
    phone: blank(v.phone),
    bio: blank(v.bio),
    color: v.color,
  };
}

/** Staff portal → My profile: the owner form without the calendar colour (owner-only). */
export const myProfileFormSchema = staffFormSchema.omit({ color: true });
export type MyProfileFormValues = z.input<typeof myProfileFormSchema>;
export type MyProfileFormOutput = z.output<typeof myProfileFormSchema>;

export function toMyStaffUpdate(v: MyProfileFormOutput): UpdateMyStaffInput {
  const p = toStaffUpdate({ ...v, color: '#000000' });
  return { displayName: p.displayName, role: p.role, email: p.email, phone: p.phone, bio: p.bio };
}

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

/** Staff portal → time off form: "To" and reason are optional (a single day when "To" is empty). */
export const timeOffFormSchema = z
  .object({
    fromDay: calendarDateSchema,
    toDay: z.union([z.literal(''), calendarDateSchema]),
    reason: z.string().trim().max(200),
  })
  .refine((v) => v.toDay === '' || v.toDay >= v.fromDay, {
    error: 'End date must be on or after the start date',
    path: ['toDay'],
  });
export type TimeOffForm = z.infer<typeof timeOffFormSchema>;

export function toCreateTimeOff(v: TimeOffForm): CreateTimeOffInput {
  return {
    fromDay: v.fromDay,
    toDay: v.toDay === '' ? v.fromDay : v.toDay,
    reason: v.reason === '' ? null : v.reason,
  };
}

/** Join screen (`/join/[token]`): profile + weekly hours in one form. Photo is added later from the portal. */
export const joinFormSchema = z.object({
  displayName: profileFields.displayName,
  role: z.string().trim().max(60),
  weekdays: staffHoursSchema.shape.weekdays,
});
export type JoinFormValues = z.input<typeof joinFormSchema>;
export type JoinFormOutput = z.output<typeof joinFormSchema>;

/** Mon–Fri 09:00–17:00 to start from; the joiner adjusts before accepting (0 = Monday … 6 = Sunday). */
export const DEFAULT_JOIN_WEEKDAYS: StaffDayHours[] = Array.from({ length: 7 }, (_, weekday) => ({
  weekday,
  isWorking: weekday < 5,
  startMin: 9 * 60,
  endMin: 17 * 60,
}));

export function toAcceptInvite(token: string, v: JoinFormOutput): AcceptInviteInput {
  return {
    token,
    profile: { displayName: v.displayName, role: v.role === '' ? null : v.role },
    hours: [...v.weekdays].sort((a, b) => a.weekday - b.weekday),
  };
}
