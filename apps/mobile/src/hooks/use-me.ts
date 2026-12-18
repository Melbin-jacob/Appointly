import { queryKeys } from '@appointly/shared';
import { useQuery } from '@tanstack/react-query';

import { api } from '@/lib/api';

export function useMe() {
  return useQuery({ queryKey: queryKeys.me(), queryFn: () => api.call('me.get') });
}
