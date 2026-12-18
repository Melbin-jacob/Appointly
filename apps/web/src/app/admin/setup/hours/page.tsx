'use client';

import { type BusinessHours, queryKeys } from '@appointly/shared';
import { en } from '@appointly/shared/copy';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { HoursForm } from '@/components/admin/HoursForm';
import { useActiveBusiness } from '@/components/shell/ActiveBusiness';
import { api } from '@/lib/api-client';

export default function HoursStep() {
  const { businessId } = useActiveBusiness();
  const router = useRouter();
  const qc = useQueryClient();
  const hours = useQuery({
    queryKey: queryKeys.businessHours(businessId),
    queryFn: ({ signal }) => api.call('business.getHours', { businessId, signal }),
  });
  const save = useMutation({
    mutationFn: (body: BusinessHours) => api.call('business.setHours', { body, businessId }),
    onSuccess: (data) => {
      qc.setQueryData(queryKeys.businessHours(businessId), data);
      router.push('/admin/setup/services');
    },
  });

  return (
    <section aria-labelledby="step-title" className="flex flex-col gap-4">
      <h2 id="step-title" className="text-2xl">
        {en.setup.hours.title}
      </h2>
      <p className="text-ink-2">{en.setup.hours.intro}</p>
      <ApiErrorNotice
        error={hours.error ?? save.error}
        onRetry={hours.error ? () => void hours.refetch() : undefined}
      />
      {hours.data ? (
        <HoursForm
          initial={hours.data}
          submitLabel={en.setup.saveContinue}
          pending={save.isPending}
          onSubmit={(v) => {
            save.mutate(v);
          }}
        />
      ) : hours.isPending ? (
        <p className="text-ink-3">{en.common.loading}</p>
      ) : null}
    </section>
  );
}
