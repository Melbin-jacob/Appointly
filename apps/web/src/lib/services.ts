import type { Service, Staff } from '@appointly/shared';
import { intlLocale } from '@appointly/shared';
import { format, type Messages } from '@appointly/shared/copy';

/** "45 min · +10 min clean-up · $35.00" (clean-up and price only when set). */
export function serviceMeta(
  s: Pick<Service, 'durationMins' | 'bufferMins' | 'price' | 'currency'>,
  t: Messages,
): string {
  const parts = [format(t.services.form.durationOption, { n: s.durationMins })];
  if (s.bufferMins > 0) parts.push(format(t.services.buffer, { n: s.bufferMins }));
  if (s.price !== null) {
    parts.push(
      new Intl.NumberFormat(intlLocale(t.locale), { style: 'currency', currency: s.currency }).format(
        s.price,
      ),
    );
  }
  return parts.join(' · ');
}

/** Who can do it: "Any team member", or the active assigned members by name (by id, never by name). */
export function serviceStaffText(
  s: Pick<Service, 'staffMode' | 'staffIds'>,
  team: readonly Pick<Staff, 'id' | 'displayName'>[],
  t: Messages,
): string {
  if (s.staffMode === 'any') return t.services.anyStaff;
  const names = team.filter((m) => s.staffIds.includes(m.id)).map((m) => m.displayName);
  return names.length > 0 ? names.join(', ') : t.services.noStaff;
}
