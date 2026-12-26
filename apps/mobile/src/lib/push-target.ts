import type { MemberRole } from '@appointly/shared';
import type { Href } from 'expo-router';

/**
 * Where a tapped push opens (data from the server's `sendPush`: `{ kind, appointmentId? }`). Staff land on
 * Requests, which also holds the show-up card; owners open the booking, or the dashboard for billing.
 */
export function pushTarget(data: unknown, role: MemberRole | undefined): Href {
  const d = typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
  const id = typeof d.appointmentId === 'string' ? d.appointmentId : null;
  if (role === 'staff') return '/staff';
  if (role === 'owner') {
    if (id) return { pathname: '/booking/[id]', params: { id } };
    return '/owner';
  }
  return '/';
}
