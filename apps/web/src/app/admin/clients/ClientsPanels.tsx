'use client';

import { queryKeys } from '@appointly/shared';
import { en, format } from '@appointly/shared/copy';
import { useInfiniteQuery, useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useDeferredValue, useState } from 'react';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { ReliabilityBadge } from '@/components/admin/ReliabilityBadge';
import { useActiveBusiness } from '@/components/shell/ActiveBusiness';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { api } from '@/lib/api-client';

const PAGE_SIZE = 25;

/** Save text as a file through a temporary object URL (no data in the DOM beyond the link itself). */
function downloadText(text: string, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Clients by name: search (name, email or phone), reliability badge, tags, blocked; CSV export (owner). */
export function ClientsPanels() {
  const { businessId, role } = useActiveBusiness();
  const [q, setQ] = useState('');
  const term = useDeferredValue(q.trim());
  const list = useInfiniteQuery({
    queryKey: queryKeys.clients(businessId, { q: term, limit: PAGE_SIZE }),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      api.call('clients.list', {
        query: {
          limit: PAGE_SIZE,
          ...(term ? { q: term } : {}),
          ...(pageParam ? { cursor: pageParam } : {}),
        },
        businessId,
        signal,
      }),
    getNextPageParam: (last) => last.nextCursor,
  });
  const exportCsv = useMutation({
    mutationFn: () => api.call('export.clientsCsv', { businessId }),
    onSuccess: (text) => {
      downloadText(text, 'clients.csv', 'text/csv;charset=utf-8');
    },
  });
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 sm:max-w-sm">
          <TextField
            label={en.clients.search}
            hint={en.clients.searchHint}
            type="search"
            autoComplete="off"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
            }}
          />
        </div>
        {role === 'owner' ? (
          <Button
            type="button"
            variant="ghost"
            disabled={exportCsv.isPending}
            onClick={() => {
              exportCsv.mutate();
            }}
          >
            {en.clients.export}
          </Button>
        ) : null}
      </div>
      <ApiErrorNotice error={exportCsv.error} />

      <section
        aria-label={en.clients.title}
        aria-busy={list.isFetching}
        className="rounded-card border-border bg-card shadow-card border"
      >
        {list.error && !list.data ? (
          <div className="p-4">
            <ApiErrorNotice error={list.error} onRetry={() => void list.refetch()} />
          </div>
        ) : list.isPending ? (
          <p className="text-ink-3 p-4">{en.common.loading}</p>
        ) : items.length === 0 ? (
          <p className="text-ink-3 p-4">
            {term ? format(en.clients.noMatches, { q: term }) : en.clients.empty}
          </p>
        ) : (
          <>
            <ul>
              {items.map((c) => {
                const contact = [c.phone, c.email].filter(Boolean).join(' · ');
                return (
                  <li key={c.id} className="border-border border-b last:border-b-0">
                    <Link
                      href={`/admin/clients/${c.id}`}
                      className="hover:bg-paper flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2 font-semibold [overflow-wrap:anywhere]">
                          {c.name}
                          <ReliabilityBadge reliability={c.reliability} />
                          {c.isBlocked ? (
                            <span className="bg-ink text-paper rounded-control px-1.5 text-xs font-semibold">
                              {en.clients.blocked}
                            </span>
                          ) : null}
                        </span>
                        {contact ? (
                          <span className="text-ink-2 block text-sm [overflow-wrap:anywhere]">{contact}</span>
                        ) : null}
                      </span>
                      {c.tags.length ? (
                        <span className="flex flex-wrap gap-1">
                          {c.tags.map((t) => (
                            <span key={t} className="bg-gold-lt text-ink-2 rounded-full px-2 text-xs">
                              {t}
                            </span>
                          ))}
                        </span>
                      ) : null}
                      <span className="text-ink-3 text-sm whitespace-nowrap">
                        {c.reliability.total === 1
                          ? en.clients.visitsOne
                          : format(en.clients.visits, { n: c.reliability.total })}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            {list.hasNextPage ? (
              <div className="p-4">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={list.isFetchingNextPage}
                  onClick={() => void list.fetchNextPage()}
                >
                  {list.isFetchingNextPage ? en.common.loading : en.clients.loadMore}
                </Button>
              </div>
            ) : null}
            {list.error ? (
              <div className="px-4 pb-4">
                <ApiErrorNotice error={list.error} onRetry={() => void list.refetch()} />
              </div>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
