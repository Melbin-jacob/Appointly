'use client';

import { type ReactNode, useCallback, useEffect, useRef } from 'react';

import { useCopy } from '@/lib/i18n/client';

import { type ActiveBusiness, ActiveBusinessProvider } from './ActiveBusiness';
import { LiveUpdates } from './LiveUpdates';
import { SidebarContent } from './SidebarContent';

/**
 * Admin layout (PRD §5.1): fixed dark sidebar (220 px) + main panel; at ≤ 680 px the sidebar becomes an
 * off-canvas drawer. The drawer is a native modal <dialog>: focus is trapped, the page behind is inert, Esc
 * closes it and focus returns to the menu button. Logical properties only, so it mirrors under dir="rtl".
 */
export function AdminShell({
  business,
  email,
  children,
}: {
  business: ActiveBusiness;
  email: string | null;
  children: ReactNode;
}) {
  const t = useCopy();
  const drawer = useRef<HTMLDialogElement>(null);
  const close = useCallback(() => drawer.current?.close(), []);

  // Leaving the mobile breakpoint with the drawer open would leave an invisible modal: close it.
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 681px)');
    const onChange = () => {
      if (mq.matches) close();
    };
    mq.addEventListener('change', onChange);
    return () => {
      mq.removeEventListener('change', onChange);
    };
  }, [close]);

  return (
    <ActiveBusinessProvider value={business}>
      <LiveUpdates />
      <a
        href="#main"
        className="bg-gold text-on-gold rounded-control sr-only z-50 px-4 py-2 focus:not-sr-only focus:fixed focus:start-4 focus:top-4"
      >
        {t.shell.skipToContent}
      </a>
      <div className="flex min-h-dvh">
        <aside className="bg-sidebar-bg sticky top-0 hidden h-dvh w-[var(--sidebar-w)] shrink-0 min-[681px]:block">
          <SidebarContent email={email} idPrefix="sidebar" />
        </aside>

        <dialog
          ref={drawer}
          aria-label={t.shell.mainNav}
          className="drawer bg-sidebar-bg m-0 h-dvh max-h-none w-[min(var(--sidebar-w),85vw)] max-w-none p-0 text-white backdrop:bg-black/50 open:flex open:flex-col min-[681px]:hidden"
          style={{ insetInlineStart: 0, insetInlineEnd: 'auto' }}
          onClick={(e) => {
            // A click on the backdrop lands on the <dialog> itself.
            if (e.target === e.currentTarget) close();
          }}
        >
          <div className="flex justify-end p-2">
            <button
              type="button"
              onClick={close}
              aria-label={t.shell.closeMenu}
              className="rounded-control flex size-11 items-center justify-center text-2xl text-white/80 hover:bg-white/10"
            >
              <span aria-hidden="true">✕</span>
            </button>
          </div>
          <div className="min-h-0 flex-1">
            <SidebarContent email={email} idPrefix="drawer" onNavigate={close} />
          </div>
        </dialog>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="border-border bg-paper/90 sticky top-0 z-10 flex min-h-14 items-center gap-3 border-b px-4 backdrop-blur sm:px-8">
            <button
              type="button"
              aria-label={t.shell.openMenu}
              aria-haspopup="dialog"
              onClick={() => drawer.current?.showModal()}
              className="rounded-control -ms-2 flex size-11 items-center justify-center text-xl hover:bg-black/5 min-[681px]:hidden"
            >
              <span aria-hidden="true">☰</span>
            </button>
            <p className="min-w-0 flex-1 truncate font-semibold">{business.name}</p>
            <form action="/auth/signout" method="post">
              <button
                type="submit"
                className="rounded-control border-border bg-card hover:bg-paper min-h-11 border px-4"
              >
                {t.auth.signOut}
              </button>
            </form>
          </header>
          <main id="main" tabIndex={-1} className="min-w-0 flex-1 px-4 py-6 focus:outline-none sm:px-8">
            {children}
          </main>
        </div>
      </div>
    </ActiveBusinessProvider>
  );
}
