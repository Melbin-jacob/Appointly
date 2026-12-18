import type { Service, Staff } from '@appointly/shared';

/** Active staff who offer `service` (all of them for "any" services), in list order. */
export function eligibleStaff(
  service: Pick<Service, 'staffMode' | 'staffIds'> | undefined,
  staff: readonly Pick<Staff, 'id' | 'isActive'>[],
): string[] {
  if (!service) return [];
  return staff
    .filter((s) => s.isActive && (service.staffMode === 'any' || service.staffIds.includes(s.id)))
    .map((s) => s.id);
}

/** Server errors that mean "this time no longer works": shown on the time field, and free times reloaded. */
export const SLOT_ERRORS = ['SLOT_TAKEN', 'SHOP_CLOSED', 'STAFF_OFF', 'OUTSIDE_HOURS'] as const;
export type SlotError = (typeof SLOT_ERRORS)[number];
export function isSlotError(code: string): code is SlotError {
  return (SLOT_ERRORS as readonly string[]).includes(code);
}
