import { LanguagePicker } from '@/components/LanguagePicker';
import { Button } from '@/components/ui';
import { unregisterPush } from '@/hooks/use-push';
import { supabase } from '@/lib/supabase';
import { useCopy } from '@/providers/locale';

/** Language + sign out, at the end of the owner's More tab and the staff Profile tab. */
export function AccountActions() {
  const t = useCopy();
  return (
    <>
      <LanguagePicker />
      <Button
        variant="ghost"
        label={t.auth.signOut}
        onPress={() => void unregisterPush().then(() => supabase.auth.signOut())}
      />
    </>
  );
}
