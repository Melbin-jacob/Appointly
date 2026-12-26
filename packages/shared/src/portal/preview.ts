import { queryKeys } from '../query-keys';
import type {
  Appointment,
  PendingRequest,
  Reliability,
  Service,
  ShowUpDue,
  Staff,
  StaffHours,
  TimeOff,
} from '../schemas';
import { addDaysIso, zonedParts, zonedToUtc } from '../time';
import type { PortalPart, PortalSource } from './source';

/**
 * Sample data for the owner's "👁 Preview staff portal" (PRD §2.1): Devon K., a few requests (one from a
 * client with two no-shows, one that clashes with time off), upcoming bookings, a show-up question and
 * updates. Built around `now` in the business's time zone. Fixed ids: nothing here exists in the database.
 */
const ID = {
  devon: '00000000-0000-4000-8000-0000000000d1',
  haircut: '00000000-0000-4000-8000-0000000000a1',
  fade: '00000000-0000-4000-8000-0000000000a2',
  beard: '00000000-0000-4000-8000-0000000000a3',
  colour: '00000000-0000-4000-8000-0000000000a4',
} as const;
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const clean: Reliability = {
  total: 4,
  noShows: 0,
  lateCancels: 0,
  noShowRate: 0,
  lastVisit: null,
  badge: 'none',
};
const risky: Reliability = {
  total: 5,
  noShows: 2,
  lateCancels: 1,
  noShowRate: 40,
  lastVisit: null,
  badge: 'red',
};

export interface PreviewData {
  me: Staff;
  services: Service[];
  hours: StaffHours;
  timeOff: TimeOff[];
  pending: PendingRequest[];
  upcoming: Appointment[];
  updates: Appointment[];
  showUpDue: ShowUpDue[];
}

export function buildPreviewData(now: Date, timeZone: string): PreviewData {
  const today = zonedParts(now, timeZone).date;
  const at = (days: number, minute: number) => zonedToUtc(addDaysIso(today, days), minute, timeZone);
  const iso = (d: Date) => d.toISOString();
  const minutes = (n: number) => n * 60_000;

  const service = (id: string, name: string, durationMins: number, price: number, any: boolean): Service => ({
    id,
    name,
    description: null,
    durationMins,
    bufferMins: 0,
    price,
    currency: 'CAD',
    category: null,
    icon: null,
    staffMode: any ? 'any' : 'selected',
    staffIds: any ? [] : [ID.devon],
    isActive: true,
    displayOrder: 0,
  });
  const services = [
    service(ID.haircut, 'Haircut', 30, 35, true),
    service(ID.fade, 'Skin fade', 45, 45, false),
    service(ID.beard, 'Beard trim', 15, 20, false),
    service(ID.colour, 'Colour', 90, 120, false),
  ];

  const appt = (
    n: number,
    client: string,
    serviceId: string,
    start: Date,
    lengthMins: number,
    extra: Partial<Appointment> = {},
    reliability: Reliability = clean,
  ): Appointment => ({
    id: uuid(n),
    status: 'accepted',
    source: 'public',
    start: iso(start),
    end: iso(new Date(start.getTime() + minutes(lengthMins))),
    staffId: ID.devon,
    serviceId,
    client: { id: uuid(100 + n), name: client, phone: null, email: null, reliability },
    note: null,
    ownerNote: null,
    holdExpiresAt: null,
    escalatedAt: null,
    decidedAt: iso(new Date(now.getTime() - minutes(90))),
    decisionNote: null,
    showUpAt: null,
    cancelledAt: null,
    cancelReason: null,
    lateCancel: false,
    createdAt: iso(new Date(now.getTime() - minutes(24 * 60))),
    ...extra,
  });
  const pendingExtra = (hours: number): Partial<Appointment> => ({
    status: 'pending',
    decidedAt: null,
    holdExpiresAt: iso(new Date(now.getTime() + minutes(hours * 60))),
    createdAt: iso(new Date(now.getTime() - minutes(30))),
  });

  const timeOffDay = addDaysIso(today, 9);
  const pending: PendingRequest[] = [
    {
      ...appt(1, 'Riley Risk', ID.fade, at(1, 10 * 60), 45, pendingExtra(20), risky),
      note: 'Short on the sides please',
      availabilityWarning: null,
    },
    {
      ...appt(2, 'Ana Plain', ID.haircut, at(2, 15 * 60 + 30), 30, pendingExtra(22)),
      availabilityWarning: null,
    },
    {
      ...appt(3, 'Sam Holiday', ID.beard, at(9, 11 * 60), 15, pendingExtra(23)),
      availabilityWarning: 'STAFF_OFF',
    },
  ];
  const started = new Date(now.getTime() - minutes(10));
  const upcoming = [
    appt(10, 'Jordan Lee', ID.haircut, started, 30, {
      decidedAt: iso(new Date(now.getTime() - minutes(2880))),
    }),
    appt(11, 'Priya Shah', ID.fade, at(1, 14 * 60), 45),
    appt(12, 'Marcus B.', ID.haircut, at(3, 9 * 60 + 30), 30, { source: 'admin' }),
  ];
  const updates = [
    appt(12, 'Marcus B.', ID.haircut, at(3, 9 * 60 + 30), 30, { source: 'admin' }),
    appt(13, 'Lee Late', ID.beard, at(4, 16 * 60), 15, {
      status: 'declined',
      decidedAt: iso(new Date(now.getTime() - minutes(300))),
    }),
  ];
  // Tue–Sat 9:00–18:00 (0 = Monday … 6 = Sunday).
  const hours: StaffHours = {
    weekdays: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
      weekday,
      isWorking: weekday >= 1 && weekday <= 5,
      startMin: 9 * 60,
      endMin: 18 * 60,
    })),
  };
  return {
    me: {
      id: ID.devon,
      displayName: 'Devon K.',
      role: 'Senior Barber',
      bio: 'Fades, tapers and beard work.',
      photoUrl: null,
      email: 'devon@example.com',
      phone: null,
      color: '#2A7F62',
      permissionLevel: 1,
      isActive: true,
      hasLogin: true,
      serviceIds: [ID.fade, ID.beard],
      schedule: hours.weekdays,
    },
    services,
    hours,
    timeOff: [{ id: uuid(50), fromDay: timeOffDay, toDay: addDaysIso(timeOffDay, 2), reason: 'Family trip' }],
    pending,
    upcoming,
    updates,
    showUpDue: [{ id: uuid(10), clientName: 'Jordan Lee', startsAt: iso(started) }],
  };
}

export function previewSource(businessId: string, data: PreviewData): PortalSource {
  const done = () => Promise.resolve();
  return {
    preview: true,
    key: (part: PortalPart) => queryKeys.portalPreview(businessId, part),
    affected: () => [],
    pending: () => Promise.resolve(data.pending),
    upcoming: () => Promise.resolve(data.upcoming),
    updates: () => Promise.resolve(data.updates),
    showUpDue: () => Promise.resolve(data.showUpDue),
    me: () => Promise.resolve(data.me),
    hours: () => Promise.resolve(data.hours),
    timeOff: () => Promise.resolve(data.timeOff),
    services: () => Promise.resolve(data.services),
    decide: done,
    showUp: done,
    updateMe: done,
    uploadPhoto: () => Promise.resolve(null),
    clearPhoto: done,
    setHours: done,
    addTimeOff: done,
    deleteTimeOff: done,
    setServices: done,
  };
}
