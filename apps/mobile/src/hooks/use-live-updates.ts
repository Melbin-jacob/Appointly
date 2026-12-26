import {
  appointmentChangeKeys,
  appointmentsSubscription,
  type MemberRole,
  REALTIME_DEBOUNCE_MS,
} from '@appointly/shared';
import { REALTIME_SUBSCRIBE_STATES, type RealtimeChannel } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { supabase } from '@/lib/supabase';

/**
 * Live bookings on mobile (web `LiveUpdates`, ARCHITECTURE §3.10): a Supabase Realtime subscription to
 * `appointments` (RLS applies) that invalidates booking-derived queries, debounced. Events missed while the
 * socket was down (background, no signal) are not replayed, so it also refetches after a reconnect and when the
 * app comes back to the foreground.
 */
export function useLiveUpdates(
  member: { businessId: string; role: MemberRole; staffId: string | null } | null,
) {
  const qc = useQueryClient();
  const businessId = member?.businessId ?? '';
  const role = member?.role;
  const staffId = member?.staffId ?? null;

  useEffect(() => {
    const sub = role && businessId ? appointmentsSubscription({ businessId, role, staffId }) : null;
    if (!sub) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let wasSubscribed = false;
    let channel: RealtimeChannel | undefined;
    let cancelled = false;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        for (const queryKey of appointmentChangeKeys(businessId)) void qc.invalidateQueries({ queryKey });
      }, REALTIME_DEBOUNCE_MS);
    };
    // Join with the signed-in user's token (else Realtime treats the socket as anonymous and RLS shows nothing).
    void supabase.realtime.setAuth().then(() => {
      if (cancelled) return;
      channel = supabase
        .channel(sub.channel)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'appointments', filter: sub.filter },
          refresh,
        )
        .subscribe((status) => {
          if (status !== REALTIME_SUBSCRIBE_STATES.SUBSCRIBED) return;
          if (wasSubscribed) refresh();
          wasSubscribed = true;
        });
    });
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
      appState.remove();
      if (channel) void supabase.removeChannel(channel);
    };
  }, [businessId, role, staffId, qc]);
}
