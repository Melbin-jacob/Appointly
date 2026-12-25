'use client';

import { closeMessage, heightMessage } from '@appointly/widget/protocol';
import { type ReactNode, useEffect, useRef } from 'react';

/**
 * Booking pages opened by the embeddable widget (`?embed=1`, inside an iframe on a shop's website): report the
 * content height to the parent so an inline frame fits without inner scrolling, and pass Escape on so the
 * widget's dialog closes. Height is not sensitive, so any
 * parent may receive it; the widget only trusts messages from this app's origin and its own frame.
 */
export function EmbedFrame({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || window.parent === window) return;
    const post = () => {
      window.parent.postMessage(heightMessage(el.getBoundingClientRect().height), '*');
    };
    const ro = new ResizeObserver(post);
    ro.observe(el);
    post();
    // Escape inside the frame never reaches the widget's dialog on the parent page: ask it to close.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) window.parent.postMessage(closeMessage(), '*');
    };
    window.addEventListener('keydown', onKey);
    return () => {
      ro.disconnect();
      window.removeEventListener('keydown', onKey);
    };
  }, []);
  return <div ref={box}>{children}</div>;
}
