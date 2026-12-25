'use client';

import { appointmentChangeKeys, appointmentsSubscription, REALTIME_DEBOUNCE_MS } from '@appointly/shared';
import { REALTIME_SUBSCRIBE_STATES, type RealtimeChannel } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { supabaseBrowser } from '@/lib/supabase-browser';

import { useActiveBusiness } from './ActiveBusiness';

/**
 * Live bookings (ARCHITECTURE §3.10): a Supabase Realtime subscription to `appointments` (RLS applies) that
 * invalidates booking-derived queries, debounced. After a dropped connection comes back it refetches once,
 * since events sent while offline are not replayed. Renders nothing.
 */
export function LiveUpdates() {
  const { businessId, role, staffId } = useActiveBusiness();
  const qc = useQueryClient();

  useEffect(() => {
    const sub = appointmentsSubscription({ businessId, role, staffId });
    if (!sub) return;
    const supabase = supabaseBrowser();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let wasSubscribed = false;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        for (const queryKey of appointmentChangeKeys(businessId)) void qc.invalidateQueries({ queryKey });
      }, REALTIME_DEBOUNCE_MS);
    };
    let channel: RealtimeChannel | undefined;
    let cancelled = false;
    // Join with the signed-in user's token (else Realtime treats the socket as anonymous and RLS shows nothing).
    // The client may not have loaded the session yet on first render, so set it explicitly first.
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
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [businessId, role, staffId, qc]);

  return null;
}
