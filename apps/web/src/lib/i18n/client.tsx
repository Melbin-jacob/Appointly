'use client';

import type { Locale } from '@appointly/shared';
import type { Messages } from '@appointly/shared/copy';
import { createContext, type ReactNode, useContext } from 'react';
import { z } from 'zod';

import { zodLocale } from './zod-locale';

const CopyContext = createContext<Messages | null>(null);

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
 * the page. The legal documents stay on the server (`Messages` has no `legal.pages`). In the browser it also
 * switches Zod's built-in messages.
 */
export function CopyProvider({ copy, children }: { copy: Messages; children: ReactNode }) {
  configureZod(copy.locale);
  return <CopyContext.Provider value={copy}>{children}</CopyContext.Provider>;
}

/** The active locale's copy. */
export function useCopy(): Messages {
  const copy = useContext(CopyContext);
  if (!copy) throw new Error('useCopy() needs <CopyProvider> (app/providers.tsx)');
  return copy;
}

export function useLocale(): Locale {
  return useCopy().locale;
}
