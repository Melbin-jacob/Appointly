import type { Metadata } from 'next';

import { getServerCopy } from '@/lib/i18n/server';

import { SettingsPanels } from './SettingsPanels';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getServerCopy();
  return { title: t.settings.title };
}

/** Business profile, hours + slot length, special days, cancellation policy, SMS status. */
export default async function SettingsPage() {
  const t = await getServerCopy();
  return (
    <>
      <div className="mb-6">
        <h1 className="text-3xl">{t.settings.title}</h1>
        <p className="text-ink-2 mt-1">{t.settings.intro}</p>
      </div>
      <SettingsPanels />
    </>
  );
}
