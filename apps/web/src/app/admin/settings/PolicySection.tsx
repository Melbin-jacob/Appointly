'use client';

import {
  BRAND,
  type CancellationPolicy,
  type PolicyForm,
  policyFormSchema,
  queryKeys,
  toCancellationPolicy,
} from '@appointly/shared';
import { en, format } from '@appointly/shared/copy';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm, useWatch } from 'react-hook-form';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/text-field';
import { TextAreaField } from '@/components/ui/TextAreaField';
import { api } from '@/lib/api-client';

import { SavedNote, SettingsCard } from './SettingsPanels';

/** Cancellation policy: notice hours (late-cancel rule), stated fee, policy text. Deposit kept as stored. */
export function PolicySection({ businessId }: { businessId: string }) {
  const policy = useQuery({
    queryKey: queryKeys.cancellationPolicy(businessId),
    queryFn: ({ signal }) => api.call('business.getCancellationPolicy', { businessId, signal }),
  });
  const business = useQuery({
    queryKey: queryKeys.business(businessId),
    queryFn: ({ signal }) => api.call('business.get', { businessId, signal }),
  });
  return (
    <SettingsCard id="policy" title={en.settings.policy.title} intro={en.settings.policy.intro}>
      <ApiErrorNotice error={policy.error} onRetry={() => void policy.refetch()} />
      {policy.data ? (
        <PolicyFormView
          businessId={businessId}
          current={policy.data.policy}
          currency={business.data?.business.currency ?? 'CAD'}
        />
      ) : policy.isPending ? (
        <p className="text-ink-3">{en.common.loading}</p>
      ) : null}
    </SettingsCard>
  );
}

function PolicyFormView({
  businessId,
  current,
  currency,
}: {
  businessId: string;
  current: CancellationPolicy;
  currency: string;
}) {
  const qc = useQueryClient();
  const form = useForm<PolicyForm>({
    resolver: zodResolver(policyFormSchema),
    defaultValues: {
      hoursNotice: current.hoursNotice,
      feeType: current.feeType,
      feeAmount: current.feeAmount === null ? '' : String(current.feeAmount),
      policyText: current.policyText ?? '',
    },
  });
  const errors = form.formState.errors;
  const feeType = useWatch({ control: form.control, name: 'feeType' });
  const save = useMutation({
    mutationFn: (v: PolicyForm) =>
      api.call('business.setCancellationPolicy', { body: toCancellationPolicy(v, current), businessId }),
    onSuccess: (_, v) => {
      form.reset(v);
      return qc.invalidateQueries({ queryKey: queryKeys.cancellationPolicy(businessId) });
    },
  });

  return (
    <form
      noValidate
      onSubmit={(e) => {
        void form.handleSubmit((v) => {
          save.mutate(v);
        })(e);
      }}
      className="flex flex-col gap-3"
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <TextField
          label={en.settings.policy.hoursNotice}
          type="number"
          inputMode="numeric"
          min={0}
          max={336}
          error={errors.hoursNotice?.message}
          {...form.register('hoursNotice', { valueAsNumber: true })}
        />
        <SelectField
          label={en.settings.policy.feeType}
          options={[
            { value: 'none', label: en.settings.policy.feeNone },
            { value: 'fixed', label: en.settings.policy.feeFixed },
            { value: 'percentage', label: en.settings.policy.feePercentage },
          ]}
          {...form.register('feeType')}
        />
        {feeType === 'none' ? null : (
          <TextField
            label={en.settings.policy.feeAmount}
            inputMode="decimal"
            hint={
              feeType === 'fixed'
                ? format(en.settings.policy.feeAmountHintFixed, { currency })
                : en.settings.policy.feeAmountHintPercentage
            }
            error={errors.feeAmount?.message}
            {...form.register('feeAmount')}
          />
        )}
      </div>
      {feeType === 'none' ? null : (
        <p className="text-ink-3 text-sm">{format(en.settings.policy.feeNote, { product: BRAND.name })}</p>
      )}
      <TextAreaField
        label={en.settings.policy.policyText}
        rows={4}
        error={errors.policyText?.message}
        {...form.register('policyText')}
      />
      <ApiErrorNotice error={save.error} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? en.common.loading : en.settings.policy.save}
        </Button>
        <SavedNote show={save.isSuccess && !form.formState.isDirty} />
      </div>
    </form>
  );
}
