import type { ApiClient } from '../api-client';
import { queryKeys } from '../query-keys';
import type {
  Appointment,
  CreateTimeOffInput,
  PendingRequest,
  Service,
  ShowUpDue,
  Staff,
  StaffHours,
  TimeOff,
  UpdateMyStaffInput,
} from '../schemas';
import { recentDecisions, UPDATES_DAYS } from './updates';

/** What a staff-portal screen reads; each part has its own query key. */
export type PortalPart =
  'pending' | 'upcoming' | 'updates' | 'showUpDue' | 'me' | 'hours' | 'timeOff' | 'services';

/**
 * The staff portal's data seam. `live` calls the API as the signed-in staff member; `preview` (owner's
 * "👁 Preview staff portal") serves sample data and its writes do nothing. Screens never call `api` directly.
 */
export interface PortalSource {
  preview: boolean;
  key: (part: PortalPart) => readonly unknown[];
  /** Keys to refresh after a write touching `part` (none in preview: nothing changed). */
  affected: (part: PortalPart) => (readonly unknown[])[];
  pending: (signal?: AbortSignal) => Promise<PendingRequest[]>;
  upcoming: (signal?: AbortSignal) => Promise<Appointment[]>;
  updates: (signal?: AbortSignal) => Promise<Appointment[]>;
  showUpDue: (signal?: AbortSignal) => Promise<ShowUpDue[]>;
  me: (signal?: AbortSignal) => Promise<Staff>;
  hours: (signal?: AbortSignal) => Promise<StaffHours>;
  timeOff: (signal?: AbortSignal) => Promise<TimeOff[]>;
  services: (signal?: AbortSignal) => Promise<Service[]>;
  decide: (id: string, accepted: boolean) => Promise<void>;
  showUp: (id: string, showed: boolean) => Promise<void>;
  updateMe: (body: UpdateMyStaffInput) => Promise<void>;
  /** Upload a resized JPEG and save it on the profile; returns the URL to show (null in preview). */
  uploadPhoto: (jpeg: Blob) => Promise<string | null>;
  clearPhoto: () => Promise<void>;
  setHours: (body: StaffHours) => Promise<void>;
  addTimeOff: (body: CreateTimeOffInput) => Promise<void>;
  deleteTimeOff: (id: string) => Promise<void>;
  setServices: (serviceIds: string[]) => Promise<void>;
}

/**
 * Live data through the caller's API client. `uploadSigned` puts a resized photo in Storage and returns its
 * public URL (web); without it `uploadPhoto` fails (mobile has no photo picker yet).
 */
export function liveSource(
  api: ApiClient,
  businessId: string,
  uploadSigned?: (
    bucket: 'staff-photos',
    signed: { token: string; publicUrl: string },
    blob: Blob,
  ) => Promise<string>,
): PortalSource {
  const k: Record<PortalPart, readonly unknown[]> = {
    pending: queryKeys.pendingMine(businessId),
    upcoming: queryKeys.myBookings(businessId, 'upcoming'),
    updates: queryKeys.myBookings(businessId, 'updates'),
    showUpDue: queryKeys.showUpDue(businessId),
    me: queryKeys.staffMe(businessId),
    hours: queryKeys.staffMeHours(businessId),
    timeOff: queryKeys.staffMeTimeOff(businessId),
    services: queryKeys.services(businessId),
  };
  const bookings = queryKeys.appointments(businessId).slice(0, 3);
  const staff = queryKeys.staff(businessId);
  const affected: Record<PortalPart, (readonly unknown[])[]> = {
    // Any booking change: every list derived from bookings lives under `appointments`.
    pending: [bookings],
    upcoming: [bookings],
    updates: [bookings],
    showUpDue: [bookings, queryKeys.clients(businessId).slice(0, 3)],
    me: [staff],
    // Hours and time off change what can be booked (and the warnings on requests).
    hours: [staff, bookings],
    timeOff: [staff, bookings],
    services: [staff, k.services],
  };
  const ctx = { businessId };
  return {
    preview: false,
    key: (part) => k[part],
    affected: (part) => affected[part],
    pending: async (signal) => (await api.call('appointments.pendingMine', { ...ctx, signal })).items,
    upcoming: async (signal) =>
      (
        await api.call('appointments.list', {
          ...ctx,
          signal,
          // Started in the last hour still counts as "now" (show-up is asked at start + 5 min).
          query: { status: ['accepted'], from: new Date(Date.now() - 3_600_000).toISOString(), limit: 50 },
        })
      ).items,
    updates: async (signal) =>
      recentDecisions(
        (
          await api.call('appointments.list', {
            ...ctx,
            signal,
            query: {
              status: ['accepted', 'declined'],
              from: new Date(Date.now() - UPDATES_DAYS * 86_400_000).toISOString(),
              limit: 50,
            },
          })
        ).items,
        Date.now(),
      ).slice(0, 10),
    showUpDue: async (signal) => (await api.call('appointments.showUpDue', { ...ctx, signal })).items,
    me: async (signal) => (await api.call('staffMe.get', { ...ctx, signal })).staff,
    hours: (signal) => api.call('staffMe.getHours', { ...ctx, signal }),
    timeOff: async (signal) => (await api.call('staffMe.listTimeOff', { ...ctx, signal })).items,
    services: async (signal) => (await api.call('services.list', { ...ctx, signal })).items,
    decide: async (id, accepted) => {
      await api.call('appointments.decide', { ...ctx, params: { id }, body: { accepted } });
    },
    showUp: async (id, showed) => {
      await api.call('appointments.showUp', { ...ctx, params: { id }, body: { showed } });
    },
    updateMe: async (body) => {
      await api.call('staffMe.update', { ...ctx, body });
    },
    uploadPhoto: async (jpeg) => {
      const signed = await api.call('staffMe.photoUpload', {
        ...ctx,
        body: { contentType: 'image/jpeg', size: jpeg.size },
      });
      if (!uploadSigned) throw new Error('Photo upload is not available here');
      const url = await uploadSigned('staff-photos', signed, jpeg);
      await api.call('staffMe.update', { ...ctx, body: { photoUrl: url } });
      return url;
    },
    clearPhoto: async () => {
      await api.call('staffMe.update', { ...ctx, body: { photoUrl: null } });
    },
    setHours: async (body) => {
      await api.call('staffMe.setHours', { ...ctx, body });
    },
    addTimeOff: async (body) => {
      await api.call('staffMe.addTimeOff', { ...ctx, body });
    },
    deleteTimeOff: async (id) => {
      await api.call('staffMe.deleteTimeOff', { ...ctx, params: { id } });
    },
    setServices: async (serviceIds) => {
      await api.call('staffMe.setServices', { ...ctx, body: { serviceIds } });
    },
  };
}
