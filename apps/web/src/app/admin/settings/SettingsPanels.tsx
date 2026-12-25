'use client';

import { useActiveBusiness } from '@/components/shell/ActiveBusiness';
import { Notice } from '@/components/ui/notice';
import { useCopy } from '@/lib/i18n/client';

import { HoursSection } from './HoursSection';
import { PolicySection } from './PolicySection';
import { ProfileSection } from './ProfileSection';
import { SmsSection } from './SmsSection';
import { SpecialDaysSection } from './SpecialDaysSection';

const SECTIONS = [
  { id: 'profile', key: 'profile' },
  { id: 'hours', key: 'hours' },
  { id: 'special-days', key: 'special' },
  { id: 'policy', key: 'policy' },
  { id: 'sms', key: 'sms' },
] as const satisfies readonly { id: string; key: 'profile' | 'hours' | 'special' | 'policy' | 'sms' }[];

/** One page, a card per section; each saves on its own. Owner only (the API enforces it too). */
export function SettingsPanels() {
  const t = useCopy();
  const { businessId, role } = useActiveBusiness();
  if (role !== 'owner') return <Notice tone="info">{t.settings.ownerOnly}</Notice>;

  return (
    <div className="flex flex-col gap-6">
      <nav aria-label={t.settings.sectionsLabel}>
        <ul className="flex flex-wrap gap-2">
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                className="rounded-control border-border bg-card hover:bg-paper flex min-h-11 items-center border px-3 text-sm font-semibold"
              >
                {t.settings[s.key].title}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <ProfileSection businessId={businessId} />
      <HoursSection businessId={businessId} />
      <SpecialDaysSection businessId={businessId} />
      <PolicySection businessId={businessId} />
      <SmsSection businessId={businessId} />
    </div>
  );
}

/** Card wrapper shared by the sections: anchor target + heading. */
export function SettingsCard({
  id,
  title,
  intro,
  children,
}: {
  id: string;
  title: string;
  intro?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="rounded-card border-border bg-card flex scroll-mt-20 flex-col gap-4 border p-4 sm:p-6"
    >
      <div>
        <h2 id={`${id}-title`} className="text-2xl">
          {title}
        </h2>
        {intro ? <p className="text-ink-2 mt-1">{intro}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** "Saved" next to a save button; announced politely. */
export function SavedNote({ show }: { show: boolean }) {
  const t = useCopy();
  return (
    <span role="status" className="text-success font-semibold">
      {show ? t.settings.saved : ''}
    </span>
  );
}
