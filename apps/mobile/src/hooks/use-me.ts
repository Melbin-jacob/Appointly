import { meResponseSchema, queryKeys } from '@appointly/shared';
import { useQuery } from '@tanstack/react-query';

import { api } from '@/lib/api';

export function useMe() {
  return useQuery({ queryKey: queryKeys.me(), queryFn: () => api.request('/me', meResponseSchema) });
}
