import { AccountActions } from '@/components/AccountActions';
import { Screen } from '@/components/ui';
import { useCopy } from '@/providers/locale';

/** Tab shell (Phase 4 navigation); its content comes with the owner screens item. */
export default function Tab() {
  const t = useCopy();
  return (
    <Screen title={t.shell.nav.more}>
      <AccountActions />
    </Screen>
  );
}
