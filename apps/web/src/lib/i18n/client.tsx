'use client';

import type { Copy, Locale } from '@appointly/shared';
import { createContext, type ReactNode, useContext } from 'react';
import { z } from 'zod';

import { zodLocale } from './zod-locale';

const CopyContext = createContext<Copy | null>(null);

let zodConfigured: Locale | null = null;

/** Zod's built-in messages follow the page language (browser only; the server never shows them). */
function configureZod(locale: Locale): void {
  if (typeof window === 'undefined' || zodConfigured === locale || locale === 'en') return;
  zodConfigured = locale;
  void zodLocale(locale).then((config) => z.config(config));
}

/**
 * Makes the request's copy available to client components (`useCopy`). The root layout passes the server's copy
 * for the request's language, so the browser never downloads the other translations; changing language reloads
 * the page. In the browser it also switches Zod's built-in messages.
 */
export function CopyProvider({ copy, children }: { copy: Copy; children: ReactNode }) {
  configureZod(copy.locale);
  return <CopyContext.Provider value={copy}>{children}</CopyContext.Provider>;
}

/** The active locale's copy. */
export function useCopy(): Copy {
  const copy = useContext(CopyContext);
  if (!copy) throw new Error('useCopy() needs <CopyProvider> (app/providers.tsx)');
  return copy;
}

export function useLocale(): Locale {
  return useCopy().locale;
}
