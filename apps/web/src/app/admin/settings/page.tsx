import { en } from '@appointly/shared/copy';
import type { Metadata } from 'next';

import { SettingsPanels } from './SettingsPanels';

export const metadata: Metadata = { title: en.settings.title };

/** Business profile, hours + slot length, special days, cancellation policy, SMS status. */
export default function SettingsPage() {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-3xl">{en.settings.title}</h1>
        <p className="text-ink-2 mt-1">{en.settings.intro}</p>
      </div>
      <SettingsPanels />
    </>
  );
}
