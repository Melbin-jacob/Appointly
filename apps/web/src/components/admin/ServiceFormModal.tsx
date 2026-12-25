'use client';

import {
  queryKeys,
  type Service,
  type ServiceFormOutput,
  serviceFormSchema,
  type ServiceFormValues,
  type Staff,
  toServiceInput,
} from '@appointly/shared';
import { format } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/text-field';
import { TextAreaField } from '@/components/ui/TextAreaField';
import { api } from '@/lib/api-client';
import { useCopy } from '@/lib/i18n/client';
import { localized } from '@/lib/i18n/resolver';

const DURATIONS = [15, 30, 45, 60, 75, 90, 120, 150, 180, 240];
const BUFFERS = [0, 5, 10, 15, 30];

/** The list, plus the current value when it isn't one of the presets (set elsewhere or by an older form). */
function withCurrent(list: readonly number[], current: number | undefined): number[] {
  return current === undefined || list.includes(current)
    ? [...list]
    : [...list, current].sort((a, b) => a - b);
}

interface Props {
  businessId: string;
  /** Active team members who can be assigned. */
  team: readonly Staff[];
  /** Edit this service; omitted → add. */
  service?: Service;
  onClose: () => void;
  onSaved: (name: string) => void;
}

/** Add / edit a service (PRD §2.1 Services): name, icon, category, duration, clean-up, price, who can do it. */
export function ServiceFormModal({ businessId, team, service, onClose, onSaved }: Props) {
  const t = useCopy();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);
  const close = () => dialog.current?.close();
  const qc = useQueryClient();
  const titleId = useId();
  const staffErrorId = useId();

  const form = useForm<ServiceFormValues, unknown, ServiceFormOutput>({
    resolver: localized(zodResolver(serviceFormSchema), t),
    defaultValues: {
      name: service?.name ?? '',
      description: service?.description ?? '',
      durationMins: service?.durationMins ?? 30,
      bufferMins: service?.bufferMins ?? 0,
      price: service?.price === null || service?.price === undefined ? '' : service.price.toFixed(2),
      category: service?.category ?? '',
      icon: service?.icon ?? '',
      staffMode: service?.staffMode ?? 'any',
      // Only people who can still be assigned; removed members drop off on save.
      staffIds: (service?.staffIds ?? []).filter((id) => team.some((s) => s.id === id)),
    },
  });
  const errors = form.formState.errors;
  const staffMode = useWatch({ control: form.control, name: 'staffMode' });

  const save = useMutation({
    mutationFn: async (v: ServiceFormOutput) => {
      const body = toServiceInput(v);
      if (service) await api.call('services.update', { params: { id: service.id }, body, businessId });
      else await api.call('services.create', { body, businessId });
    },
    onSuccess: async (_, v) => {
      await qc.invalidateQueries({ queryKey: queryKeys.services(businessId) });
      onSaved(v.name);
      close();
    },
  });

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      className="bg-card text-ink rounded-card m-auto max-h-[min(100dvh,56rem)] w-[min(34rem,100vw)] max-w-none p-0 backdrop:bg-black/50 open:flex open:flex-col"
    >
      <div className="border-border flex items-center gap-3 border-b p-4">
        <h2 id={titleId} className="min-w-0 flex-1 text-2xl [overflow-wrap:anywhere]">
          {service ? format(t.services.form.editTitle, { name: service.name }) : t.services.form.addTitle}
        </h2>
        <button
          type="button"
          onClick={close}
          aria-label={t.services.form.close}
          className="rounded-control flex size-11 shrink-0 items-center justify-center text-xl hover:bg-black/5"
        >
          <span aria-hidden="true">✕</span>
        </button>
      </div>
      <form
        noValidate
        onSubmit={(e) => {
          void form.handleSubmit((v) => {
            save.mutate(v);
          })(e);
        }}
        className="flex min-h-0 flex-col gap-3 overflow-y-auto p-4"
      >
        <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
          <TextField
            label={t.services.form.name}
            placeholder={t.services.form.namePlaceholder}
            error={errors.name?.message}
            {...form.register('name')}
          />
          <TextField
            label={t.services.form.icon}
            hint={t.services.form.iconHint}
            error={errors.icon?.message}
            {...form.register('icon')}
          />
        </div>
        <TextField
          label={t.services.form.category}
          placeholder={t.services.form.categoryPlaceholder}
          error={errors.category?.message}
          {...form.register('category')}
        />
        <div className="grid gap-3 sm:grid-cols-3">
          <SelectField
            label={t.services.form.duration}
            options={withCurrent(DURATIONS, service?.durationMins).map((n) => ({
              value: n,
              label: format(t.services.form.durationOption, { n }),
            }))}
            error={errors.durationMins?.message}
            {...form.register('durationMins', { valueAsNumber: true })}
          />
          <SelectField
            label={t.services.form.buffer}
            options={withCurrent(BUFFERS, service?.bufferMins).map((n) => ({
              value: n,
              label: n === 0 ? t.services.form.bufferNone : format(t.services.form.bufferOption, { n }),
            }))}
            error={errors.bufferMins?.message}
            {...form.register('bufferMins', { valueAsNumber: true })}
          />
          <TextField
            label={t.services.form.price}
            inputMode="decimal"
            hint={t.services.form.priceHint}
            error={errors.price?.message}
            {...form.register('price')}
          />
        </div>
        <TextAreaField
          label={t.services.form.description}
          error={errors.description?.message}
          {...form.register('description')}
        />

        <fieldset
          className="flex flex-col gap-2"
          aria-describedby={errors.staffIds ? staffErrorId : undefined}
        >
          <legend className="text-ink-2 mb-1 font-medium">{t.services.form.staffLegend}</legend>
          {(['any', 'selected'] as const).map((mode) => (
            <label key={mode} className="flex min-h-11 items-center gap-3">
              <input
                type="radio"
                value={mode}
                className="size-5 accent-current"
                {...form.register('staffMode')}
              />
              {mode === 'any' ? t.services.form.staffAny : t.services.form.staffSelected}
            </label>
          ))}
          {staffMode === 'selected' ? (
            team.length === 0 ? (
              <p className="text-ink-3 ps-8 text-sm">{t.services.form.noTeam}</p>
            ) : (
              <div className="flex flex-col ps-8">
                {team.map((s) => (
                  <label key={s.id} className="flex min-h-11 items-center gap-3 [overflow-wrap:anywhere]">
                    <input type="checkbox" value={s.id} className="size-5" {...form.register('staffIds')} />
                    {s.displayName}
                  </label>
                ))}
              </div>
            )
          ) : null}
          {errors.staffIds ? (
            <p id={staffErrorId} className="text-rose text-sm" role="alert">
              {errors.staffIds.message}
            </p>
          ) : null}
        </fieldset>

        <ApiErrorNotice error={save.error} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" onClick={close}>
            {t.services.form.cancel}
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? t.common.loading : t.services.form.save}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
