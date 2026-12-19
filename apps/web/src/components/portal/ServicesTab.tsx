'use client';

import type { Service, Staff } from '@appointly/shared';
import { en } from '@appointly/shared/copy';
import { useForm } from 'react-hook-form';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { Button } from '@/components/ui/button';
import { serviceMeta } from '@/lib/services';

import { usePortalQuery, usePortalWrite } from './PortalContext';

/**
 * "Services I offer". Only services the owner limited to selected staff are a choice: an "Any team member"
 * service is offered by everyone, so it shows ticked and locked (the stored link for it is kept as is).
 */
export function ServicesTab() {
  const me = usePortalQuery('me', (s) => s.me);
  const services = usePortalQuery('services', (s) => s.services);
  return (
    <section aria-labelledby="services-title" className="flex flex-col gap-3">
      <div>
        <h2 id="services-title" className="text-2xl">
          {en.portal.services.title}
        </h2>
        <p className="text-ink-2">{en.portal.services.intro}</p>
      </div>
      <ApiErrorNotice
        error={me.error ?? services.error}
        onRetry={() => {
          void me.refetch();
          void services.refetch();
        }}
      />
      {me.data && services.data ? (
        <ServicesForm me={me.data} services={services.data.filter((s) => s.isActive)} />
      ) : (
        <p className="text-ink-3">{en.common.loading}</p>
      )}
    </section>
  );
}

function ServicesForm({ me, services }: { me: Staff; services: Service[] }) {
  const choosable = services.filter((s) => s.staffMode === 'selected');
  const { register, handleSubmit } = useForm<{ ids: string[] }>({
    defaultValues: { ids: me.serviceIds.filter((id) => choosable.some((s) => s.id === id)) },
  });
  const save = usePortalWrite(
    'services',
    (s, ids: string[]) => s.setServices(ids),
    () => en.portal.services.saved,
  );
  if (services.length === 0) return <p className="text-ink-3">{en.portal.services.empty}</p>;
  // Links to services outside the choice (any-staff, or removed) are kept untouched.
  const kept = me.serviceIds.filter((id) => !choosable.some((s) => s.id === id));

  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        void handleSubmit((v) => {
          save.mutate([...kept, ...v.ids]);
        })(e);
      }}
    >
      <fieldset className="rounded-card border-border bg-card flex flex-col border p-3">
        <legend className="sr-only">{en.portal.services.title}</legend>
        {services.map((s) =>
          s.staffMode === 'any' ? (
            <label
              key={s.id}
              className="text-ink-2 flex min-h-11 items-center gap-3 [overflow-wrap:anywhere]"
            >
              <input type="checkbox" className="size-5" checked disabled readOnly />
              <span>
                <span className="font-semibold">{s.name}</span> · {serviceMeta(s)}
                <span className="text-ink-3 block text-sm">{en.portal.services.everyone}</span>
              </span>
            </label>
          ) : (
            <label key={s.id} className="flex min-h-11 items-center gap-3 [overflow-wrap:anywhere]">
              <input type="checkbox" className="accent-gold size-5" value={s.id} {...register('ids')} />
              <span>
                <span className="font-semibold">{s.name}</span> · {serviceMeta(s)}
              </span>
            </label>
          ),
        )}
      </fieldset>
      <ApiErrorNotice error={save.error} />
      <div>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? en.common.loading : en.portal.services.save}
        </Button>
      </div>
    </form>
  );
}
