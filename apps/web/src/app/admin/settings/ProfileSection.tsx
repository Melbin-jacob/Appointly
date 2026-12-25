'use client';

import {
  ApiError,
  type BusinessProfile,
  type BusinessProfileFormOutput,
  businessProfileFormSchema,
  type BusinessProfileFormValues,
  queryKeys,
  toBusinessUpdate,
} from '@appointly/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useId, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { SelectField } from '@/components/ui/SelectField';
import { TextField } from '@/components/ui/text-field';
import { TextAreaField } from '@/components/ui/TextAreaField';
import { api } from '@/lib/api-client';
import { useCopy } from '@/lib/i18n/client';
import { localized } from '@/lib/i18n/resolver';
import { LOGO_PX, resizeImage, uploadSigned } from '@/lib/photo-upload';

import { SavedNote, SettingsCard } from './SettingsPanels';

/** IANA zones the browser knows, plus the current one (always selectable). Client-only render. */
function timeZones(current: string): string[] {
  const all = Intl.supportedValuesOf('timeZone');
  return all.includes(current) ? all : [current, ...all];
}

export function ProfileSection({ businessId }: { businessId: string }) {
  const t = useCopy();
  const business = useQuery({
    queryKey: queryKeys.business(businessId),
    queryFn: ({ signal }) => api.call('business.get', { businessId, signal }),
  });
  return (
    <SettingsCard id="profile" title={t.settings.profile.title}>
      <ApiErrorNotice error={business.error} retry />
      {business.data ? (
        <>
          <LogoField businessId={businessId} business={business.data.business} />
          <ProfileForm businessId={businessId} business={business.data.business} />
        </>
      ) : business.isPending ? (
        <p className="text-ink-3">{t.common.loading}</p>
      ) : null}
    </SettingsCard>
  );
}

function ProfileForm({ businessId, business }: { businessId: string; business: BusinessProfile }) {
  const t = useCopy();
  const qc = useQueryClient();
  const router = useRouter();
  const form = useForm<BusinessProfileFormValues, unknown, BusinessProfileFormOutput>({
    resolver: localized(zodResolver(businessProfileFormSchema), t),
    defaultValues: {
      name: business.name,
      address: business.address,
      phone: business.phone ?? '',
      description: business.description ?? '',
      googleMapsLink: business.googleMapsLink ?? '',
      showPricingTab: business.showPricingTab,
      pricingInfo: business.pricingInfo ?? '',
      timezone: business.timezone,
    },
  });
  const errors = form.formState.errors;
  const showPricing = useWatch({ control: form.control, name: 'showPricingTab' });
  const save = useMutation({
    mutationFn: (v: BusinessProfileFormOutput) =>
      api.call('business.update', { body: toBusinessUpdate(v), businessId }),
    onSuccess: async (_, v) => {
      form.reset(v);
      // Everything under the business (hours, calendar, bookings) reads the time zone: refresh it all.
      await qc.invalidateQueries({ queryKey: queryKeys.business(businessId) });
      // The shell's business name and time zone come from the server layout.
      router.refresh();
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
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField label={t.settings.profile.name} error={errors.name?.message} {...form.register('name')} />
        <TextField
          label={t.settings.profile.phone}
          type="tel"
          autoComplete="tel"
          error={errors.phone?.message}
          {...form.register('phone')}
        />
      </div>
      <TextField
        label={t.settings.profile.address}
        autoComplete="street-address"
        error={errors.address?.message}
        {...form.register('address')}
      />
      <TextField
        label={t.settings.profile.maps}
        type="url"
        placeholder={t.settings.profile.mapsPlaceholder}
        error={errors.googleMapsLink?.message}
        {...form.register('googleMapsLink')}
      />
      <TextAreaField
        label={t.settings.profile.description}
        error={errors.description?.message}
        {...form.register('description')}
      />
      <div className="max-w-md">
        <SelectField
          label={t.settings.profile.timezone}
          hint={t.settings.profile.timezoneHint}
          options={timeZones(business.timezone).map((z) => ({ value: z, label: z.replaceAll('_', ' ') }))}
          error={errors.timezone?.message}
          {...form.register('timezone')}
        />
      </div>
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" className="accent-gold size-5" {...form.register('showPricingTab')} />
        {t.settings.profile.showPricing}
      </label>
      {showPricing ? (
        <TextAreaField
          label={t.settings.profile.pricingInfo}
          error={errors.pricingInfo?.message}
          {...form.register('pricingInfo')}
        />
      ) : null}
      <ApiErrorNotice error={save.error} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? t.common.loading : t.settings.profile.save}
        </Button>
        <SavedNote show={save.isSuccess && !form.formState.isDirty} />
      </div>
    </form>
  );
}

/** Logo: resized to ≤512 px PNG in the browser, uploaded to a signed URL, then saved on the business. */
function LogoField({ businessId, business }: { businessId: string; business: BusinessProfile }) {
  const t = useCopy();
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const invalidate = () => qc.invalidateQueries({ queryKey: queryKeys.business(businessId), exact: true });

  const upload = useMutation({
    mutationFn: async (file: File) => {
      const blob = await resizeImage(file, LOGO_PX, 'image/png');
      const signed = await api.call('business.logoUpload', {
        body: { contentType: 'image/png', size: blob.size },
        businessId,
      });
      const url = await uploadSigned('logos', signed, blob);
      await api.call('business.update', { body: { logoUrl: url }, businessId });
    },
    onSuccess: invalidate,
  });
  const clear = useMutation({
    mutationFn: () => api.call('business.update', { body: { logoUrl: null }, businessId }),
    onSuccess: invalidate,
  });
  const busy = upload.isPending || clear.isPending;
  const decodeFailed = upload.error !== null && !(upload.error instanceof ApiError);

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-ink-2 mb-1 font-medium">{t.settings.profile.logo}</legend>
      <div className="flex flex-wrap items-center gap-3">
        {business.logoUrl ? (
          // Our own storage, already resized; next/image would only add remote-pattern config.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={business.logoUrl}
            alt=""
            className="border-border bg-paper size-16 rounded-lg border object-contain"
          />
        ) : null}
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label={t.settings.profile.chooseLogo}
          aria-describedby={hintId}
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) upload.mutate(file);
          }}
        />
        <Button type="button" variant="ghost" disabled={busy} onClick={() => input.current?.click()}>
          {upload.isPending ? t.settings.profile.uploading : t.settings.profile.chooseLogo}
        </Button>
        {business.logoUrl ? (
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={() => {
              clear.mutate();
            }}
          >
            {t.settings.profile.removeLogo}
          </Button>
        ) : null}
      </div>
      <p id={hintId} className="text-ink-3 text-sm">
        {t.settings.profile.logoHint}
      </p>
      {decodeFailed ? (
        <Notice tone="error">{t.settings.profile.logoError}</Notice>
      ) : (
        <ApiErrorNotice error={upload.error ?? clear.error} />
      )}
    </fieldset>
  );
}
