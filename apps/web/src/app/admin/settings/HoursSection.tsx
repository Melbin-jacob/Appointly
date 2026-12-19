'use client';

import { type BusinessHours, queryKeys } from '@appointly/shared';
import { en } from '@appointly/shared/copy';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { HoursForm } from '@/components/admin/HoursForm';
import { api } from '@/lib/api-client';

import { SavedNote, SettingsCard } from './SettingsPanels';

/** PRD §2.1 "Business Hours & Booking Slots": per-weekday open/close + slot length (PUT /business/hours). */
export function HoursSection({ businessId }: { businessId: string }) {
  const qc = useQueryClient();
  const hours = useQuery({
    queryKey: queryKeys.businessHours(businessId),
    queryFn: ({ signal }) => api.call('business.getHours', { businessId, signal }),
  });
  const save = useMutation({
    mutationFn: (body: BusinessHours) => api.call('business.setHours', { body, businessId }),
    // Hours change free times and the calendar grid (both under `appointments`).
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.businessHours(businessId) }),
        qc.invalidateQueries({ queryKey: queryKeys.appointments(businessId) }),
      ]),
  });

  return (
    <SettingsCard id="hours" title={en.settings.hours.title} intro={en.settings.hours.intro}>
      <ApiErrorNotice
        error={hours.error ?? save.error}
        onRetry={hours.error ? () => void hours.refetch() : undefined}
      />
      {hours.data ? (
        <HoursForm
          initial={hours.data}
          submitLabel={en.settings.hours.save}
          pending={save.isPending}
          onSubmit={(v) => {
            save.mutate(v);
          }}
          aside={<SavedNote show={save.isSuccess} />}
        />
      ) : hours.isPending ? (
        <p className="text-ink-3">{en.common.loading}</p>
      ) : null}
    </SettingsCard>
  );
}
