'use client';

import { ApiError, manageTokenSchema, queryKeys, uuidSchema } from '@appointly/shared';
import { format, type Messages } from '@appointly/shared/copy';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { Notice } from '@/components/ui/notice';
import { TextAreaField } from '@/components/ui/TextAreaField';
import { TwoTapButton } from '@/components/ui/TwoTapButton';
import { api } from '@/lib/api-client';
import { whenLabel } from '@/lib/book/helpers';
import { useCopy } from '@/lib/i18n/client';

import { ReviewForm } from './ReviewForm';

const card = 'rounded-card border-border bg-card shadow-card flex flex-col gap-4 border p-4 sm:p-6';

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => {
    window.removeEventListener('hashchange', onChange);
  };
}
/** The manage token from `#…` (client only; null while server rendering). */
function useHashToken(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => window.location.hash.slice(1),
    () => null,
  );
}

function statusLabel(status: string, t: Messages): string {
  const labels: Record<string, string> = t.book.manage.status;
  return labels[status] ?? status;
}

export function ManageBooking({
  slug,
  id,
  embedded = false,
}: {
  slug: string;
  id: string;
  embedded?: boolean;
}) {
  const t = useCopy();
  const bookHref = (s: string) => (embedded ? (`/book/${s}?embed=1` as const) : (`/book/${s}` as const));
  const hash = useHashToken();
  const token = hash !== null && manageTokenSchema.safeParse(hash).success ? hash : null;
  const validId = uuidSchema.safeParse(id).success;
  const qc = useQueryClient();
  const [reason, setReason] = useState('');
  const [reviewed, setReviewed] = useState(false);

  const view = useQuery({
    queryKey: queryKeys.publicBooking(id),
    queryFn: () => api.call('public.viewBooking', { params: { id }, body: { token: token ?? '' } }),
    enabled: token !== null && validId,
    retry: false,
  });
  const cancel = useMutation({
    mutationFn: () =>
      api.call('public.cancelBooking', { params: { id }, body: { token: token ?? '', reason } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.publicBooking(id) }),
  });

  const invalidLink = hash !== null && (!token || !validId);
  if (invalidLink || view.isError) {
    const status = view.error instanceof ApiError ? view.error.status : null;
    return (
      <section className={card}>
        <h1 className="text-2xl">{t.book.manage.title}</h1>
        {invalidLink || status === 404 ? (
          <p>{t.book.manage.notFound}</p>
        ) : (
          <ApiErrorNotice error={view.error} retry />
        )}
        <Link href={bookHref(slug)} className="text-gold-text font-semibold underline">
          {t.book.manage.bookAgain}
        </Link>
      </section>
    );
  }
  const b = view.data;
  if (!b) {
    return (
      <section className={card} aria-busy="true">
        <h1 className="text-2xl">{t.book.manage.loading}</h1>
      </section>
    );
  }
  return (
    <section className={card} aria-labelledby="manage-title">
      <div>
        <p className="text-ink-3 text-sm">{b.businessName}</p>
        <h1 id="manage-title" className="text-3xl">
          {t.book.manage.title}
        </h1>
      </div>
      <dl className="grid gap-2">
        <div>
          <dt className="text-ink-3 text-sm">{t.book.service}</dt>
          <dd className="font-semibold">
            {b.serviceName} · {b.staffName}
          </dd>
        </div>
        <div>
          <dt className="text-ink-3 text-sm">{t.book.time}</dt>
          <dd className="font-semibold">{whenLabel(b.start, b.timezone, t.locale)}</dd>
        </div>
        <div>
          <dt className="sr-only">Status</dt>
          <dd>
            <span className="rounded-control bg-paper border-border inline-block border px-2 py-0.5 text-sm font-semibold">
              {statusLabel(b.status, t)}
            </span>
          </dd>
        </div>
      </dl>

      {cancel.isSuccess ? (
        <Notice tone="success">
          {t.book.manage.cancelled}
          {cancel.data.lateCancel ? <span className="block">{t.book.manage.lateCancel}</span> : null}
        </Notice>
      ) : null}

      {b.canCancel && !cancel.isSuccess ? (
        <div className="border-border flex flex-col gap-3 border-t pt-4">
          <TextAreaField
            label={t.book.manage.reason}
            maxLength={500}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
            }}
          />
          <ApiErrorNotice error={cancel.error} />
          <div>
            <TwoTapButton
              label={t.book.manage.cancel}
              ariaLabel={format('{label}: {when}', {
                label: t.book.manage.cancel,
                when: whenLabel(b.start, b.timezone, t.locale),
              })}
              disabled={cancel.isPending}
              onConfirm={() => {
                cancel.mutate();
              }}
            />
          </div>
        </div>
      ) : null}

      {b.canReview || reviewed ? (
        <ReviewForm
          appointmentId={id}
          token={token ?? ''}
          businessName={b.businessName}
          onDone={() => {
            // Keep the thanks on screen; the refreshed booking no longer offers the form.
            setReviewed(true);
            void qc.invalidateQueries({ queryKey: queryKeys.publicBooking(id) });
          }}
        />
      ) : null}

      <Link href={bookHref(b.businessSlug)} className="text-gold-text font-semibold underline">
        {t.book.manage.bookAgain}
      </Link>
    </section>
  );
}
