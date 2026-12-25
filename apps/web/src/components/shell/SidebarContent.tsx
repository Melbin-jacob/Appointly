'use client';

import { BRAND } from '@appointly/shared';
import { en, format } from '@appointly/shared/copy';
import type { Route } from 'next';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { ThemeToggle } from './ThemeToggle';

/** Admin sections. Each Phase 3 screen adds its entry when it ships (no links to unbuilt pages). */
export const ADMIN_NAV: { href: Route; label: string; exact?: boolean }[] = [
  { href: '/admin', label: en.shell.nav.dashboard, exact: true },
  { href: '/admin/calendar', label: en.shell.nav.calendar },
  { href: '/admin/appointments', label: en.shell.nav.appointments },
  { href: '/admin/clients', label: en.shell.nav.clients },
  { href: '/admin/waitlist', label: en.shell.nav.waitlist },
  { href: '/admin/staff', label: en.shell.nav.staff },
  { href: '/admin/services', label: en.shell.nav.services },
  { href: '/admin/settings', label: en.shell.nav.settings },
];

function isActive(pathname: string, href: string, exact?: boolean): boolean {
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

/** Brand, main navigation, account and theme — shared by the fixed sidebar and the mobile drawer. */
export function SidebarContent({
  email,
  idPrefix,
  onNavigate,
}: {
  email: string | null;
  /** Distinguishes the sidebar and drawer copies (radio group names must be unique). */
  idPrefix: string;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  return (
    <div className="flex h-full min-h-0 flex-col gap-6 p-4">
      <p className="font-heading text-gold text-xl font-bold">{BRAND.name}</p>
      <nav aria-label={en.shell.mainNav} className="min-h-0 flex-1 overflow-y-auto">
        <ul className="flex flex-col gap-1">
          {ADMIN_NAV.map((item) => {
            const active = isActive(pathname, item.href, item.exact);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  onClick={onNavigate}
                  className={`rounded-control flex min-h-11 items-center px-3 hover:bg-white/10 hover:text-white ${
                    active
                      ? 'bg-white/10 font-semibold text-white shadow-[inset_3px_0_0_var(--gold)] rtl:shadow-[inset_-3px_0_0_var(--gold)]'
                      : 'text-white/75'
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="flex flex-col gap-3">
        {email ? (
          <p className="text-xs [overflow-wrap:anywhere] text-white/60">
            {format(en.shell.signedInAs, { email })}
          </p>
        ) : null}
        <ThemeToggle name={`${idPrefix}-theme`} />
      </div>
    </div>
  );
}
