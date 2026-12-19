import {
  appointmentSchema,
  pendingRequestSchema,
  serviceSchema,
  showUpDueSchema,
  staffHoursSchema,
  staffSchema,
  timeOffSchema,
} from '@appointly/shared';
import { describe, expect, it } from 'vitest';

import { buildPreviewData, previewSource } from './preview';
import { recentDecisions } from './updates';

const NOW = new Date('2027-03-10T15:00:00Z');

describe('buildPreviewData', () => {
  const d = buildPreviewData(NOW, 'America/Toronto');

  it('matches the API schemas, so screens render it exactly like live data', () => {
    expect(staffSchema.safeParse(d.me).success).toBe(true);
    expect(staffHoursSchema.safeParse(d.hours).success).toBe(true);
    for (const s of d.services) expect(serviceSchema.safeParse(s).success).toBe(true);
    for (const t of d.timeOff) expect(timeOffSchema.safeParse(t).success).toBe(true);
    for (const p of d.pending) expect(pendingRequestSchema.safeParse(p).success).toBe(true);
    for (const a of [...d.upcoming, ...d.updates]) expect(appointmentSchema.safeParse(a).success).toBe(true);
    for (const s of d.showUpDue) expect(showUpDueSchema.safeParse(s).success).toBe(true);
  });

  it('shows the cases worth previewing: a red-badge client, a warning and a due show-up', () => {
    expect(d.pending.some((p) => p.client.reliability.badge === 'red')).toBe(true);
    expect(d.pending.some((p) => p.availabilityWarning === 'STAFF_OFF')).toBe(true);
    expect(d.showUpDue).toHaveLength(1);
    expect(Date.parse(d.showUpDue[0]?.startsAt ?? '')).toBeLessThan(NOW.getTime());
    // Requests are in the future, at business-local wall times (10:00 Toronto = 15:00 UTC before 14 March DST).
    expect(d.pending.every((p) => Date.parse(p.start) > NOW.getTime())).toBe(true);
    expect(d.pending[0]?.start).toBe('2027-03-11T15:00:00.000Z');
  });

  it('writes nothing: every mutation resolves and no keys are refreshed', async () => {
    const src = previewSource('b', d);
    expect(src.preview).toBe(true);
    expect(src.affected('pending')).toEqual([]);
    await expect(src.decide('x', true)).resolves.toBeUndefined();
    await expect(src.uploadPhoto(new Blob())).resolves.toBeNull();
    expect(src.key('me')[0]).toBe('portal-preview');
  });
});

describe('recentDecisions', () => {
  it('keeps the last two weeks of decisions, newest first', () => {
    const d = buildPreviewData(NOW, 'UTC');
    const old = { ...d.upcoming[1], decidedAt: '2027-02-01T00:00:00Z' } as (typeof d.upcoming)[number];
    const out = recentDecisions([...d.updates, old], NOW.getTime());
    expect(out.map((a) => a.client.name)).toEqual(['Marcus B.', 'Lee Late']);
  });
});
