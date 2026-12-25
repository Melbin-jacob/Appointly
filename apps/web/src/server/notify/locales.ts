import 'server-only';

import { DEFAULT_LOCALE, isLocale, type Locale } from '@appointly/shared';

import { log } from '../log';
import type { Db } from '../supabase';

/**
 * Saved languages of signed-up people (auth user metadata `locale`, set by the language picker, D-19), for the
 * messages we send them. Unknown or unreadable → the default. One lookup per distinct user.
 */
export async function userLocales(db: Db, userIds: readonly (string | null)[]): Promise<Map<string, Locale>> {
  const ids = [...new Set(userIds.filter((u): u is string => u !== null))];
  const entries = await Promise.all(
    ids.map(async (id): Promise<[string, Locale]> => {
      const { data, error } = await db.auth.admin.getUserById(id);
      if (error) {
        log('warn', 'user locale lookup failed', { code: error.code ?? 'unknown' });
        return [id, DEFAULT_LOCALE];
      }
      const saved: unknown = data.user.user_metadata['locale'];
      return [id, isLocale(saved) ? saved : DEFAULT_LOCALE];
    }),
  );
  return new Map(entries);
}
