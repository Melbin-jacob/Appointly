import { type Locale } from '@appointly/shared';
import { type Copy, getCopy } from '@appointly/shared/copy';
import * as SecureStore from 'expo-secure-store';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { accountLocale, applyLocale, deviceLocaleTag, initialLocale, LOCALE_STORE_KEY } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

interface LocaleState {
  copy: Copy;
  /** The layout direction of this launch differs from the language's; it switches on the next launch. */
  restartForDirection: boolean;
  /** Save a language on this device and, when signed in, on the account (emails and other devices follow it). */
  choose: (locale: Locale) => Promise<void>;
  /** At sign-in: the account's language wins, or the account adopts this device's. */
  syncAccount: (metadata: Record<string, unknown> | undefined) => Promise<void>;
}

const LocaleContext = createContext<LocaleState | null>(null);

function saveOnDevice(locale: Locale): Promise<void> {
  return SecureStore.setItemAsync(LOCALE_STORE_KEY, locale).catch(() => undefined);
}

async function saveOnAccount(locale: Locale): Promise<void> {
  try {
    const { data } = await supabase.auth.getSession();
    if (data.session) await supabase.auth.updateUser({ data: { locale } });
  } catch {
    // Best effort: the device keeps the choice either way.
  }
}

/**
 * The app's language (D-19): the choice saved on this device, else the device language. Renders nothing until
 * the saved choice is read, so screens never flash in another language.
 */
export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale | null>(null);

  useEffect(() => {
    void SecureStore.getItemAsync(LOCALE_STORE_KEY)
      .catch(() => null)
      .then((saved) => {
        setLocale(initialLocale(saved, deviceLocaleTag()));
      });
  }, []);

  // Applied while rendering (idempotent), so the screens' first validation already uses the language.
  const restartForDirection = useMemo(
    () => (locale ? applyLocale(locale).restartForDirection : false),
    [locale],
  );

  const choose = useCallback(async (next: Locale) => {
    setLocale(next);
    await Promise.all([saveOnDevice(next), saveOnAccount(next)]);
  }, []);

  const syncAccount = useCallback(
    async (metadata: Record<string, unknown> | undefined) => {
      if (!locale) return;
      const action = accountLocale(metadata, locale);
      if ('use' in action) {
        setLocale(action.use);
        await saveOnDevice(action.use);
      } else {
        await saveOnAccount(action.save);
      }
    },
    [locale],
  );

  const value = useMemo(
    () => (locale ? { copy: getCopy(locale), restartForDirection, choose, syncAccount } : null),
    [locale, restartForDirection, choose, syncAccount],
  );
  if (!value) return null;
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

function useLocaleState(): LocaleState {
  const state = useContext(LocaleContext);
  if (!state) throw new Error('needs <LocaleProvider> (app/_layout.tsx)');
  return state;
}

/** The active language's copy. */
export function useCopy(): Copy {
  return useLocaleState().copy;
}

export function useLocaleChoice(): Omit<LocaleState, 'copy'> & { locale: Locale } {
  const { copy, ...rest } = useLocaleState();
  return { ...rest, locale: copy.locale };
}
