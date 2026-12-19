'use client';

import { BRAND, queryKeys } from '@appointly/shared';
import { en, format } from '@appointly/shared/copy';
import { useQuery } from '@tanstack/react-query';

import { api } from '@/lib/api-client';

import { SettingsCard } from './SettingsPanels';

/** SMS is a platform-enabled add-on (PRD §1.5): status only; the owner can't toggle it here. */
export function SmsSection({ businessId }: { businessId: string }) {
  const business = useQuery({
    queryKey: queryKeys.business(businessId),
    queryFn: ({ signal }) => api.call('business.get', { businessId, signal }),
  });
  const on = business.data?.business.smsEnabled;
  return (
    <SettingsCard id="sms" title={en.settings.sms.title}>
      {on === undefined ? (
        <p className="text-ink-3">{en.common.loading}</p>
      ) : (
        <p className={on ? 'text-success font-semibold' : 'text-ink-2'}>
          {on ? en.settings.sms.on : en.settings.sms.off}
        </p>
      )}
      <p className="text-ink-3 text-sm">{format(en.settings.sms.addOn, { email: BRAND.emails.support })}</p>
    </SettingsCard>
  );
}
