import type { PublicBusiness } from '@appointly/shared';
import { hoursSummary } from '@appointly/shared';
import { format, plural } from '@appointly/shared/copy';

import { getServerCopy } from '@/lib/i18n/server';

/** Only plain https links from the shop's settings become links. */
function safeHttps(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

/** Booking page header: logo, name, rating, address, hours, phone and directions. */
export async function BusinessHeader({ pub }: { pub: PublicBusiness }) {
  const t = await getServerCopy();
  const b = pub.business;
  const hours = hoursSummary(
    pub.hours.weekdays.map((d) => ({
      weekday: d.weekday,
      isWorking: d.isOpen,
      startMin: d.openMin,
      endMin: d.closeMin,
    })),
    t.locale,
  );
  const maps = safeHttps(b.googleMapsLink);
  const logo = safeHttps(b.logoUrl);
  return (
    <header className="flex flex-col gap-3">
      <div className="flex items-center gap-4">
        {logo ? (
          // Logos are already resized on upload (≤512 px); next/image adds nothing here.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logo}
            alt=""
            width={64}
            height={64}
            className="rounded-card size-16 shrink-0 object-cover"
          />
        ) : null}
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <h1 className="text-3xl">
            <bdi>{b.name}</bdi>
          </h1>
          {b.rating.count > 0 ? (
            <p className="text-ink-2 text-sm">
              {plural(t.locale, t.book.rating, b.rating.count, { avg: b.rating.average.toFixed(1) })}
            </p>
          ) : null}
        </div>
      </div>
      {b.description ? (
        <p className="text-ink-2 [overflow-wrap:anywhere]">
          <bdi>{b.description}</bdi>
        </p>
      ) : null}
      <dl className="text-ink-2 grid gap-1 text-sm">
        <div className="[overflow-wrap:anywhere]">
          <dt className="sr-only">{t.book.directions}</dt>
          <dd>
            <bdi>{b.address}</bdi>
          </dd>
        </div>
        <div>
          <dt className="sr-only">{t.book.hours}</dt>
          <dd>{hours ?? t.book.closedAllWeek}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold">
        {b.phone ? (
          <a className="text-gold-text underline" href={`tel:${b.phone.replace(/[^\d+]/g, '')}`}>
            {format(t.book.callUs, { phone: b.phone })}
          </a>
        ) : null}
        {maps ? (
          <a className="text-gold-text underline" href={maps} target="_blank" rel="noopener noreferrer">
            {t.book.directions}
          </a>
        ) : null}
      </div>
    </header>
  );
}
