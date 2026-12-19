import type { Service, Staff } from '@appointly/shared';
import { en, format } from '@appointly/shared/copy';

/** "45 min · +10 min clean-up · $35.00" (clean-up and price only when set). */
export function serviceMeta(s: Pick<Service, 'durationMins' | 'bufferMins' | 'price' | 'currency'>): string {
  const parts = [format(en.services.form.durationOption, { n: s.durationMins })];
  if (s.bufferMins > 0) parts.push(format(en.services.buffer, { n: s.bufferMins }));
  if (s.price !== null) {
    parts.push(new Intl.NumberFormat('en-CA', { style: 'currency', currency: s.currency }).format(s.price));
  }
  return parts.join(' · ');
}

/** Who can do it: "Any team member", or the active assigned members by name (by id, never by name). */
export function serviceStaffText(
  s: Pick<Service, 'staffMode' | 'staffIds'>,
  team: readonly Pick<Staff, 'id' | 'displayName'>[],
): string {
  if (s.staffMode === 'any') return en.services.anyStaff;
  const names = team.filter((m) => s.staffIds.includes(m.id)).map((m) => m.displayName);
  return names.length > 0 ? names.join(', ') : en.services.noStaff;
}
