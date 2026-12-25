import { en, format } from '@appointly/shared/copy';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { QrCode } from '@/components/admin/QrCode';
import { CopyButton } from '@/components/ui/CopyButton';
import { Notice } from '@/components/ui/notice';
import { bookingLink, widgetSnippet } from '@/server/booking-link';
import { isBookable, setupStatus } from '@/server/queries/setup';
import { getSessionContext } from '@/server/session';
import { createCookieClient } from '@/server/supabase';

export default async function ShareStep() {
  const session = await getSessionContext();
  const biz = session?.business;
  if (!biz) redirect('/admin');
  const url = bookingLink(biz.slug);
  const snippet = widgetSnippet(biz.slug);
  const status = await setupStatus(await createCookieClient(), biz.id);

  return (
    <section aria-labelledby="step-title" className="flex flex-col gap-4">
      <h2 id="step-title" className="text-2xl">
        {en.setup.share.title}
      </h2>
      <p className="text-ink-2">{en.setup.share.intro}</p>
      {isBookable(status) ? null : <Notice tone="info">{en.setup.share.notReady}</Notice>}

      <div className="rounded-card border-border bg-card flex flex-col gap-3 border p-4">
        <label htmlFor="booking-link" className="text-ink-2 font-medium">
          {en.setup.share.linkLabel}
        </label>
        <div className="flex flex-wrap gap-2">
          <input
            id="booking-link"
            readOnly
            value={url}
            className="rounded-control border-border bg-paper text-ink min-h-11 min-w-0 flex-1 border px-3"
          />
          <CopyButton text={url} />
        </div>
      </div>

      <div className="rounded-card border-border bg-card flex flex-wrap items-center gap-6 border p-4">
        <QrCode value={url} label={format(en.setup.share.qrLabel, { url })} className="size-44 shrink-0" />
        <div className="flex min-w-0 flex-col gap-3">
          <p className="text-ink-2">{en.setup.share.qrHint}</p>
          <a href="/admin/setup/qr" download className="text-gold-text font-semibold underline">
            {en.setup.share.downloadQr}
          </a>
        </div>
      </div>

      <div className="rounded-card border-border bg-card flex flex-col gap-3 border p-4">
        <label htmlFor="widget-snippet" className="text-ink-2 font-medium">
          {en.setup.share.widgetLabel}
        </label>
        <p id="widget-hint" className="text-ink-3 text-sm">
          {en.setup.share.widgetHint}
        </p>
        <div className="flex flex-wrap items-start gap-2">
          <textarea
            id="widget-snippet"
            readOnly
            rows={3}
            dir="ltr"
            aria-describedby="widget-hint"
            value={snippet}
            className="rounded-control border-border bg-paper text-ink min-w-0 flex-1 border p-3 font-mono text-sm"
          />
          <CopyButton text={snippet} label={en.setup.share.copySnippet} />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <Link href="/admin/setup/team" className="text-ink-2 underline">
          {en.setup.back}
        </Link>
        <Link
          href="/admin"
          className="bg-gold text-on-gold rounded-control inline-flex min-h-11 items-center px-4 font-semibold hover:brightness-95"
        >
          {en.setup.share.done}
        </Link>
      </div>
    </section>
  );
}
