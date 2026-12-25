'use client';

import { type CreateServiceInput, createServiceSchema, queryKeys, type Service } from '@appointly/shared';
import { format, type Messages } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { useActiveBusiness } from '@/components/shell/ActiveBusiness';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/text-field';
import { api } from '@/lib/api-client';
import { useCopy } from '@/lib/i18n/client';
import { numberFmt } from '@/lib/i18n/intl';
import { localized } from '@/lib/i18n/resolver';

import { stepNeighbours } from '../SetupSteps';
import { StepFooter } from '../StepFooter';

const DURATIONS = [15, 30, 45, 60, 75, 90, 120, 150, 180, 240];

function summary(s: Service, t: Messages): string {
  if (s.price === null) return format(t.setup.services.summary, { duration: s.durationMins });
  const price = numberFmt(t.locale, { style: 'currency', currency: s.currency }).format(s.price);
  return format(t.setup.services.summaryPrice, { duration: s.durationMins, price });
}

export default function ServicesStep() {
  const t = useCopy();
  const { businessId } = useActiveBusiness();
  const qc = useQueryClient();
  const key = queryKeys.services(businessId);
  const services = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => api.call('services.list', { businessId, signal }),
  });
  const { register, handleSubmit, reset, formState } = useForm<CreateServiceInput>({
    resolver: localized(zodResolver(createServiceSchema), t),
    defaultValues: { name: '', durationMins: 30, price: null, staffMode: 'any' },
  });
  const add = useMutation({
    mutationFn: (body: CreateServiceInput) => api.call('services.create', { body, businessId }),
    onSuccess: () => {
      reset();
      return qc.invalidateQueries({ queryKey: key });
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.call('services.delete', { params: { id }, businessId }),
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
  const { prev, next } = stepNeighbours('services');
  // Removing deactivates (bookings keep their service); the Services page can bring it back.
  const items = (services.data?.items ?? []).filter((s) => s.isActive);

  return (
    <section aria-labelledby="step-title" className="flex flex-col gap-4">
      <h2 id="step-title" className="text-2xl">
        {t.setup.services.title}
      </h2>
      <p className="text-ink-2">{t.setup.services.intro}</p>
      <ApiErrorNotice error={services.error ?? add.error ?? remove.error} retry={Boolean(services.error)} />

      <form
        noValidate
        onSubmit={(e) => {
          void handleSubmit((v) => {
            add.mutate(v);
          })(e);
        }}
        className="rounded-card border-border bg-card grid gap-4 border p-4 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-start"
      >
        <TextField
          label={t.setup.services.name}
          error={formState.errors.name?.message}
          {...register('name')}
        />
        <SelectField
          label={t.setup.services.duration}
          options={DURATIONS.map((n) => ({
            value: n,
            label: format(t.setup.services.durationOption, { n }),
          }))}
          error={formState.errors.durationMins?.message}
          {...register('durationMins', { valueAsNumber: true })}
        />
        <TextField
          label={t.setup.services.price}
          inputMode="decimal"
          hint={t.setup.services.priceHint}
          error={formState.errors.price?.message}
          {...register('price', {
            setValueAs: (v: unknown) => {
              const t = typeof v === 'string' ? v.trim() : v;
              return t === '' || t === null || t === undefined ? null : Number(t);
            },
          })}
        />
        <Button type="submit" disabled={add.isPending} className="sm:mt-7">
          {add.isPending ? t.common.loading : t.setup.services.add}
        </Button>
      </form>

      <h3 className="text-lg">{t.setup.services.listLabel}</h3>
      {services.isPending ? (
        <p className="text-ink-3">{t.common.loading}</p>
      ) : items.length === 0 ? (
        <p className="text-ink-3">{t.setup.services.empty}</p>
      ) : (
        <ul aria-label={t.setup.services.listLabel} className="flex flex-col gap-2">
          {items.map((s) => (
            <li
              key={s.id}
              className="rounded-control border-border bg-card flex items-center justify-between gap-3 border px-3 py-2"
            >
              <span className="min-w-0 [overflow-wrap:anywhere]">
                <span className="font-semibold">{s.name}</span>{' '}
                <span className="text-ink-3 text-sm">{summary(s, t)}</span>
              </span>
              <button
                type="button"
                aria-label={format(t.setup.services.remove, { name: s.name })}
                onClick={() => {
                  remove.mutate(s.id);
                }}
                disabled={remove.isPending}
                className="rounded-control text-ink-3 hover:bg-rose-bg hover:text-rose flex size-11 shrink-0 items-center justify-center"
              >
                <span aria-hidden="true">✕</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {next ? <StepFooter prev={prev} next={next} /> : null}
    </section>
  );
}
