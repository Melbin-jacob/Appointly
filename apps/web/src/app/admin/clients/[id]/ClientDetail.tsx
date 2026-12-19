'use client';

import { ApiError, type ClientDetail as Client, clientTagSchema, queryKeys } from '@appointly/shared';
import { en, format } from '@appointly/shared/copy';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { type ReactNode, useState } from 'react';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { ReliabilityBadge } from '@/components/admin/ReliabilityBadge';
import { StatusPill } from '@/components/admin/StatusPill';
import { useActiveBusiness } from '@/components/shell/ActiveBusiness';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { api } from '@/lib/api-client';
import { useBusinessLookups } from '@/lib/use-business-lookups';

function Card({ title, id, children }: { title: string; id: string; children: ReactNode }) {
  return (
    <section
      aria-labelledby={id}
      className="rounded-card border-border bg-card shadow-card flex flex-col gap-3 border p-4"
    >
      <h2 id={id} className="text-xl">
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * Client detail (PRD §5.2 Clients): contact, reliability figures and badge, tags and online-booking block
 * (owner), team notes, and recent bookings. Each change refetches the client and every client list.
 */
export function ClientDetail({ id }: { id: string }) {
  const { businessId, timezone, role } = useActiveBusiness();
  const isOwner = role === 'owner';
  const qc = useQueryClient();
  const { lookups } = useBusinessLookups(businessId);
  const client = useQuery({
    queryKey: queryKeys.client(businessId, id),
    queryFn: ({ signal }) => api.call('clients.get', { params: { id }, businessId, signal }),
    retry: (n, err) => !(err instanceof ApiError && err.code === 'NOT_FOUND') && n < 2,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: queryKeys.clients(businessId) });

  const day = new Intl.DateTimeFormat('en-CA', { dateStyle: 'medium', timeZone: timezone });
  const when = new Intl.DateTimeFormat('en-CA', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: timezone,
  });

  const back = (
    <Link
      href="/admin/clients"
      className="text-ink-2 inline-flex min-h-11 items-center gap-1 underline-offset-4 hover:underline"
    >
      <span aria-hidden="true" className="rtl:-scale-x-100">
        ←
      </span>
      {en.clients.backToList}
    </Link>
  );

  if (client.error) {
    const missing = client.error instanceof ApiError && client.error.code === 'NOT_FOUND';
    return (
      <div className="flex flex-col gap-4">
        {back}
        {missing ? (
          <p className="text-ink-2">{en.clients.notFound}</p>
        ) : (
          <ApiErrorNotice error={client.error} onRetry={() => void client.refetch()} />
        )}
      </div>
    );
  }
  if (!client.data) return <p className="text-ink-3">{en.common.loading}</p>;
  const c = client.data.client;
  const r = c.reliability;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        {back}
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl [overflow-wrap:anywhere]">{c.name}</h1>
          <ReliabilityBadge reliability={r} />
          {c.isBlocked ? (
            <span className="bg-ink text-paper rounded-control px-2 text-sm font-semibold">
              {en.clients.blocked}
            </span>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={en.clients.contact} id="client-contact">
          {c.phone || c.email ? (
            <ul className="flex flex-col gap-1">
              {c.phone ? (
                <li>
                  <a className="underline underline-offset-4" href={`tel:${c.phone}`}>
                    {c.phone}
                  </a>
                </li>
              ) : null}
              {c.email ? (
                <li className="[overflow-wrap:anywhere]">
                  <a className="underline underline-offset-4" href={`mailto:${c.email}`}>
                    {c.email}
                  </a>
                </li>
              ) : null}
            </ul>
          ) : (
            <p className="text-ink-3">{en.clients.noContact}</p>
          )}
        </Card>

        <Card title={en.clients.stats.label} id="client-stats">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {(
              [
                [en.clients.stats.visits, String(r.total)],
                [en.clients.stats.noShows, String(r.noShows)],
                [en.clients.stats.noShowRate, `${String(r.noShowRate)}%`],
                [en.clients.stats.lateCancels, String(r.lateCancels)],
                [
                  en.clients.stats.lastVisit,
                  r.lastVisit ? day.format(new Date(r.lastVisit)) : en.clients.stats.never,
                ],
              ] as const
            ).map(([label, value]) => (
              <div key={label}>
                <dt className="text-ink-3 text-sm">{label}</dt>
                <dd
                  className={`text-lg font-semibold ${
                    label === en.clients.stats.noShows && r.badge === 'red' ? 'text-rose' : ''
                  }`}
                >
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card title={en.clients.tags} id="client-tags">
          <Tags client={c} businessId={businessId} editable={isOwner} onSaved={refresh} />
        </Card>

        {isOwner ? (
          <Card title={en.clients.block.title} id="client-block">
            <Block client={c} businessId={businessId} onSaved={refresh} />
          </Card>
        ) : null}

        <Card title={en.clients.notes} id="client-notes">
          <Notes
            client={c}
            businessId={businessId}
            onSaved={refresh}
            format={(iso) => when.format(new Date(iso))}
          />
        </Card>

        <Card title={en.clients.history} id="client-history">
          {c.recent.length === 0 ? (
            <p className="text-ink-3">{en.clients.historyEmpty}</p>
          ) : (
            <ul className="flex flex-col">
              {c.recent.map((a) => {
                const staff = lookups.staff(a.staffId);
                return (
                  <li
                    key={a.id}
                    className="border-border flex flex-wrap items-center gap-x-3 gap-y-1 border-b py-2 last:border-b-0"
                  >
                    <span className="min-w-0 flex-1">
                      <time dateTime={a.start} className="block font-semibold">
                        {when.format(new Date(a.start))}
                      </time>
                      <span className="text-ink-2 text-sm">
                        {lookups.serviceName(a.serviceId) ?? en.dashboard.unknownService} ·{' '}
                        {staff?.name ?? en.dashboard.unknownStaff}
                      </span>
                    </span>
                    <StatusPill status={a.status} />
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function Tags({
  client,
  businessId,
  editable,
  onSaved,
}: {
  client: Client;
  businessId: string;
  editable: boolean;
  onSaved: () => Promise<void>;
}) {
  const [draft, setDraft] = useState('');
  const [invalid, setInvalid] = useState<string | undefined>();
  const save = useMutation({
    mutationFn: (tags: string[]) =>
      api.call('clients.setTags', { params: { id: client.id }, body: { tags }, businessId }),
    onSuccess: onSaved,
  });
  const add = () => {
    const parsed = clientTagSchema.safeParse(draft);
    if (!parsed.success) {
      setInvalid(parsed.error.issues[0]?.message);
      return;
    }
    setInvalid(undefined);
    if (!client.tags.includes(parsed.data)) save.mutate([...client.tags, parsed.data]);
    setDraft('');
  };

  return (
    <div className="flex flex-col gap-3">
      {client.tags.length === 0 ? (
        <p className="text-ink-3">{en.clients.tagsEmpty}</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {client.tags.map((t) => (
            <li key={t} className="bg-gold-lt text-ink flex items-center gap-1 rounded-full ps-3 text-sm">
              {t}
              {editable ? (
                <button
                  type="button"
                  disabled={save.isPending}
                  aria-label={format(en.clients.removeTag, { tag: t })}
                  onClick={() => {
                    save.mutate(client.tags.filter((x) => x !== t));
                  }}
                  className="flex size-8 items-center justify-center rounded-full hover:bg-black/5"
                >
                  <span aria-hidden="true">✕</span>
                </button>
              ) : (
                <span className="pe-3" />
              )}
            </li>
          ))}
        </ul>
      )}
      {editable ? (
        <form
          noValidate
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <div className="min-w-0 flex-1">
            <TextField
              label={en.clients.newTag}
              value={draft}
              maxLength={40}
              error={invalid}
              onChange={(e) => {
                setDraft(e.target.value);
              }}
            />
          </div>
          <Button type="submit" variant="ghost" disabled={save.isPending}>
            {en.clients.addTag}
          </Button>
        </form>
      ) : null}
      <ApiErrorNotice error={save.error} />
    </div>
  );
}

function Block({
  client,
  businessId,
  onSaved,
}: {
  client: Client;
  businessId: string;
  onSaved: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const block = useMutation({
    mutationFn: () =>
      api.call('clients.block', {
        params: { id: client.id },
        body: reason.trim() ? { reason: reason.trim() } : {},
        businessId,
      }),
    onSuccess: async () => {
      setOpen(false);
      setReason('');
      await onSaved();
    },
  });
  const unblock = useMutation({
    mutationFn: () => api.call('clients.unblock', { params: { id: client.id }, businessId }),
    onSuccess: onSaved,
  });

  if (client.isBlocked) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-ink-2 [overflow-wrap:anywhere]">
          {client.blockedReason
            ? format(en.clients.block.blockedReason, { reason: client.blockedReason })
            : en.clients.block.blocked}
        </p>
        <Button
          type="button"
          variant="ghost"
          className="self-start"
          disabled={unblock.isPending}
          onClick={() => {
            unblock.mutate();
          }}
        >
          {en.clients.block.unblock}
        </Button>
        <ApiErrorNotice error={unblock.error} />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-ink-2">{en.clients.block.intro}</p>
      {open ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            block.mutate();
          }}
        >
          <TextField
            label={en.clients.block.reason}
            value={reason}
            maxLength={500}
            onChange={(e) => {
              setReason(e.target.value);
            }}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="danger" disabled={block.isPending}>
              {en.clients.block.confirm}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setOpen(false);
              }}
            >
              {en.clients.block.back}
            </Button>
          </div>
        </form>
      ) : (
        <Button
          type="button"
          variant="ghost"
          className="text-rose self-start"
          onClick={() => {
            setOpen(true);
          }}
        >
          {en.clients.block.open}
        </Button>
      )}
      <ApiErrorNotice error={block.error} />
    </div>
  );
}

function Notes({
  client,
  businessId,
  onSaved,
  format: fmt,
}: {
  client: Client;
  businessId: string;
  onSaved: () => Promise<void>;
  format: (iso: string) => string;
}) {
  const [draft, setDraft] = useState('');
  const add = useMutation({
    mutationFn: (note: string) =>
      api.call('clients.addNote', { params: { id: client.id }, body: { note }, businessId }),
    onSuccess: async () => {
      setDraft('');
      await onSaved();
    },
  });
  return (
    <div className="flex flex-col gap-3">
      <p className="text-ink-3 text-sm">{en.clients.notesHint}</p>
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (draft.trim()) add.mutate(draft.trim());
        }}
      >
        <label htmlFor="client-note" className="text-ink-2 font-medium">
          {en.clients.newNote}
        </label>
        <textarea
          id="client-note"
          rows={3}
          maxLength={2000}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
          }}
          className="rounded-control border-border bg-card text-ink border px-3 py-2 text-base"
        />
        <Button
          type="submit"
          variant="ghost"
          className="self-start"
          disabled={add.isPending || !draft.trim()}
        >
          {en.clients.addNote}
        </Button>
      </form>
      <ApiErrorNotice error={add.error} />
      {client.notes.length === 0 ? (
        <p className="text-ink-3">{en.clients.notesEmpty}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {client.notes.map((n) => (
            <li key={n.id} className="bg-paper rounded-control px-3 py-2">
              <p className="[overflow-wrap:anywhere] whitespace-pre-wrap">{n.note}</p>
              <time dateTime={n.createdAt} className="text-ink-3 text-xs">
                {fmt(n.createdAt)}
              </time>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
