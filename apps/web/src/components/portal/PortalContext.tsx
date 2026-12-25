'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, type ReactNode, useContext } from 'react';

import { useCopy } from '@/lib/i18n/client';
import type { PortalPart, PortalSource } from '@/lib/portal/source';

interface Portal {
  source: PortalSource;
  businessId: string;
  timeZone: string;
  /** Announce a result in the portal's status line (the PRD's toasts). */
  say: (message: string) => void;
}

const Ctx = createContext<Portal | null>(null);

export function PortalProvider({ value, children }: { value: Portal; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePortal(): Portal {
  const v = useContext(Ctx);
  if (!v) throw new Error('usePortal must be used inside <StaffPortal>');
  return v;
}

type Reader<T> = (source: PortalSource) => (signal?: AbortSignal) => Promise<T>;

/** Read one part through the source (live API or preview sample data, which never goes stale). */
export function usePortalQuery<T>(part: PortalPart, read: Reader<T>) {
  const { source } = usePortal();
  return useQuery({
    queryKey: source.key(part),
    queryFn: ({ signal }) => read(source)(signal),
    ...(source.preview ? { staleTime: Infinity } : {}),
  });
}

/**
 * A write through the source. Live: refreshes what it touched, then announces `message`. Preview: writes
 * nothing and says so ("Preview: nothing was saved.").
 */
export function usePortalWrite<V>(
  part: PortalPart,
  write: (source: PortalSource, vars: V) => Promise<unknown>,
  message: (vars: V) => string,
) {
  const t = useCopy();
  const { source, say } = usePortal();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: V) => write(source, vars),
    onSuccess: async (_, vars) => {
      await Promise.all(source.affected(part).map((queryKey) => qc.invalidateQueries({ queryKey })));
      say(source.preview ? `${message(vars)} ${t.portal.preview.notSaved}` : message(vars));
    },
  });
}
