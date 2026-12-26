import { queryKeys } from '@appointly/shared';
import { useQuery } from '@tanstack/react-query';

import { api } from '@/lib/api';

export function useMe() {
  return useQuery({ queryKey: queryKeys.me(), queryFn: () => api.call('me.get') });
}

/** The membership of the business `/me` made active (the first one until a shop switcher exists, D-01). */
export function useMembership() {
  const me = useMe();
  const id = me.data?.activeBusiness?.id;
  return me.data?.memberships.find((m) => m.businessId === id) ?? null;
}
