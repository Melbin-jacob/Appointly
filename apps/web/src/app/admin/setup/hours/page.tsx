'use client';

import { type BusinessHours, queryKeys } from '@appointly/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { HoursForm } from '@/components/admin/HoursForm';
import { useActiveBusiness } from '@/components/shell/ActiveBusiness';
import { api } from '@/lib/api-client';
import { useCopy } from '@/lib/i18n/client';

export default function HoursStep() {
  const t = useCopy();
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
        {t.setup.hours.title}
      </h2>
      <p className="text-ink-2">{t.setup.hours.intro}</p>
      <ApiErrorNotice error={hours.error ?? save.error} retry={Boolean(hours.error)} />
      {hours.data ? (
        <HoursForm
          initial={hours.data}
          submitLabel={t.setup.saveContinue}
          pending={save.isPending}
          onSubmit={(v) => {
            save.mutate(v);
          }}
        />
      ) : hours.isPending ? (
        <p className="text-ink-3">{t.common.loading}</p>
      ) : null}
    </section>
  );
}
