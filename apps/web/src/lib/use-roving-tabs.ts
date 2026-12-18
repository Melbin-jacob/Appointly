'use client';

import { type KeyboardEvent, useRef } from 'react';

/**
 * WAI-ARIA tabs keyboard model: ←/→ move between tabs (mirrored under dir="rtl"), Home/End jump to the ends;
 * the newly selected tab gets focus. Spread `onKeyDown` on the tablist and `ref(t)` on each tab.
 */
export function useRovingTabs<T extends string>(tabs: readonly T[], tab: T, setTab: (t: T) => void) {
  const refs = useRef<Partial<Record<T, HTMLButtonElement | null>>>({});
  const onKeyDown = (e: KeyboardEvent) => {
    const i = tabs.indexOf(tab);
    const dir = document.documentElement.dir === 'rtl' ? -1 : 1;
    let target: T | undefined;
    if (e.key === 'ArrowRight') target = tabs[(i + dir + tabs.length) % tabs.length];
    else if (e.key === 'ArrowLeft') target = tabs[(i - dir + tabs.length) % tabs.length];
    else if (e.key === 'Home') target = tabs[0];
    else if (e.key === 'End') target = tabs[tabs.length - 1];
    if (target === undefined) return;
    e.preventDefault();
    setTab(target);
    refs.current[target]?.focus();
  };
  const ref = (t: T) => (el: HTMLButtonElement | null) => {
    refs.current[t] = el;
  };
  return { onKeyDown, ref };
}
