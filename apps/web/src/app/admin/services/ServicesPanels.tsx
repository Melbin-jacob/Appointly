'use client';

import { queryKeys, type Service, type Staff } from '@appointly/shared';
import { en, format } from '@appointly/shared/copy';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { ServiceFormModal } from '@/components/admin/ServiceFormModal';
import { useActiveBusiness } from '@/components/shell/ActiveBusiness';
import { Button } from '@/components/ui/button';
import { TwoTapButton } from '@/components/ui/TwoTapButton';
import { api } from '@/lib/api-client';
import { serviceMeta, serviceStaffText } from '@/lib/services';

type Modal = { kind: 'add' } | { kind: 'edit'; service: Service } | null;

/** PRD §2.1 Services: catalogue, add/edit, who can do it, remove (deactivate) and restore. */
export function ServicesPanels() {
  const { businessId, role } = useActiveBusiness();
  const isOwner = role === 'owner';
  const [modal, setModal] = useState<Modal>(null);
  const [status, setStatus] = useState('');

  const services = useQuery({
    queryKey: queryKeys.services(businessId),
    queryFn: ({ signal }) => api.call('services.list', { businessId, signal }),
  });
  const staff = useQuery({
    queryKey: queryKeys.staff(businessId),
    queryFn: ({ signal }) => api.call('staff.list', { businessId, signal }),
  });

  const team = (staff.data?.items ?? []).filter((s) => s.isActive);
  const all = services.data?.items ?? [];
  const active = all.filter((s) => s.isActive);
  const hidden = all.filter((s) => !s.isActive);

  return (
    <div className="flex flex-col gap-6">
      {isOwner ? (
        <div className="flex justify-end">
          <Button
            type="button"
            onClick={() => {
              setModal({ kind: 'add' });
            }}
          >
            {en.services.add}
          </Button>
        </div>
      ) : null}
      <p role="status" className="text-success font-semibold empty:hidden">
        {status}
      </p>
      <ApiErrorNotice
        error={services.error ?? staff.error}
        onRetry={() => {
          void services.refetch();
          void staff.refetch();
        }}
      />

      <section aria-labelledby="services-title" className="flex flex-col gap-2">
        <h2 id="services-title" className="sr-only">
          {en.services.listLabel}
        </h2>
        {services.isPending ? (
          <p className="text-ink-3">{en.common.loading}</p>
        ) : active.length === 0 ? (
          <p className="text-ink-3">{en.services.empty}</p>
        ) : (
          <ul aria-labelledby="services-title" className="flex flex-col gap-2">
            {active.map((s) => (
              <ServiceRow
                key={s.id}
                service={s}
                team={team}
                businessId={businessId}
                canManage={isOwner}
                onEdit={() => {
                  setModal({ kind: 'edit', service: s });
                }}
                onStatus={setStatus}
              />
            ))}
          </ul>
        )}
      </section>

      {isOwner && hidden.length > 0 ? (
        <section aria-labelledby="hidden-title" className="flex flex-col gap-2">
          <h2 id="hidden-title" className="text-ink-2 text-lg">
            {en.services.hiddenLabel}
          </h2>
          <p className="text-ink-3 text-sm">{en.services.hiddenHint}</p>
          <ul aria-labelledby="hidden-title" className="flex flex-col gap-2">
            {hidden.map((s) => (
              <HiddenRow key={s.id} service={s} businessId={businessId} onStatus={setStatus} />
            ))}
          </ul>
        </section>
      ) : null}

      {modal ? (
        <ServiceFormModal
          businessId={businessId}
          team={team}
          {...(modal.kind === 'edit' ? { service: modal.service } : {})}
          onClose={() => {
            setModal(null);
          }}
          onSaved={(name) => {
            setStatus(format(en.services.saved, { name }));
          }}
        />
      ) : null}
    </div>
  );
}

function ServiceRow({
  service,
  team,
  businessId,
  canManage,
  onEdit,
  onStatus,
}: {
  service: Service;
  team: readonly Staff[];
  businessId: string;
  canManage: boolean;
  onEdit: () => void;
  onStatus: (s: string) => void;
}) {
  const qc = useQueryClient();
  const remove = useMutation({
    mutationFn: () => api.call('services.delete', { params: { id: service.id }, businessId }),
    onSuccess: () => {
      onStatus(format(en.services.removed, { name: service.name }));
      return qc.invalidateQueries({ queryKey: queryKeys.services(businessId) });
    },
  });

  return (
    <li className="rounded-card border-border bg-card flex flex-col gap-3 border p-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span
          aria-hidden="true"
          className="bg-paper flex size-11 shrink-0 items-center justify-center rounded-full text-xl"
        >
          {service.icon ?? '•'}
        </span>
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <p className="font-semibold">
            {service.name}
            {service.category ? <span className="text-ink-3 font-normal"> · {service.category}</span> : null}
          </p>
          <p className="text-ink-2 text-sm">{serviceMeta(service)}</p>
          <p className="text-ink-3 text-sm">{serviceStaffText(service, team)}</p>
        </div>
      </div>
      {canManage ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={onEdit}
            aria-label={format(en.services.editLabel, { name: service.name })}
          >
            {en.services.edit}
          </Button>
          <TwoTapButton
            label={en.services.remove}
            ariaLabel={format(en.services.removeLabel, { name: service.name })}
            disabled={remove.isPending}
            onConfirm={() => {
              remove.mutate();
            }}
          />
        </div>
      ) : null}
      {remove.error ? (
        <div className="w-full">
          <ApiErrorNotice error={remove.error} />
        </div>
      ) : null}
    </li>
  );
}

function HiddenRow({
  service,
  businessId,
  onStatus,
}: {
  service: Service;
  businessId: string;
  onStatus: (s: string) => void;
}) {
  const qc = useQueryClient();
  const restore = useMutation({
    mutationFn: () =>
      api.call('services.update', { params: { id: service.id }, body: { isActive: true }, businessId }),
    onSuccess: () => {
      onStatus(format(en.services.restored, { name: service.name }));
      return qc.invalidateQueries({ queryKey: queryKeys.services(businessId) });
    },
  });
  return (
    <li className="rounded-control border-border flex flex-col gap-2 border border-dashed px-3 py-2 sm:flex-row sm:items-center">
      <span className="text-ink-2 min-w-0 flex-1 [overflow-wrap:anywhere]">
        {service.name} <span className="text-ink-3 text-sm">· {serviceMeta(service)}</span>
      </span>
      <Button
        type="button"
        variant="ghost"
        disabled={restore.isPending}
        onClick={() => {
          restore.mutate();
        }}
        aria-label={format(en.services.restoreLabel, { name: service.name })}
      >
        {en.services.restore}
      </Button>
      {restore.error ? (
        <div className="w-full">
          <ApiErrorNotice error={restore.error} />
        </div>
      ) : null}
    </li>
  );
}
