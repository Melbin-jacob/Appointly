'use client';

import type { Messages } from '@appointly/shared/copy';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';

import { CopyProvider } from '@/lib/i18n/client';

export function Providers({ copy, children }: { copy: Messages; children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: true } },
      }),
  );
  return (
    <CopyProvider copy={copy}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </CopyProvider>
  );
}
