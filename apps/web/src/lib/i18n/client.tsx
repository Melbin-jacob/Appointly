'use client';

import { type Copy, getCopy, type Locale } from '@appointly/shared';
import { createContext, type ReactNode, useContext } from 'react';
import { z } from 'zod';

import { zodLocale } from './zod-locale';

const CopyContext = createContext<Copy>(getCopy('en'));

let zodConfigured: Locale | null = null;

/** Zod's built-in messages follow the page language (browser only; the server never shows them). */
function configureZod(locale: Locale): void {
  if (typeof window === 'undefined' || zodConfigured === locale) return;
  z.config(zodLocale(locale));
  zodConfigured = locale;
}

/**
 * Makes the request's copy available to client components (`useCopy`). Set once at the root from the server's
 * locale; changing language reloads the page. In the browser it also switches Zod's built-in messages.
 */
export function CopyProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  configureZod(locale);
  return <CopyContext.Provider value={getCopy(locale)}>{children}</CopyContext.Provider>;
}

/** The active locale's copy (English until a translation ships). */
export function useCopy(): Copy {
  return useContext(CopyContext);
}

export function useLocale(): Locale {
  return useContext(CopyContext).locale;
}
