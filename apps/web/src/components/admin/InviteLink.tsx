import { BRAND } from '@appointly/shared';
import { format } from '@appointly/shared/copy';

import { CopyButton } from '@/components/ui/CopyButton';
import { useCopy } from '@/lib/i18n/client';

/** The invite link with Copy and a mailto: so the owner can also send it from their own email app. */
export function InviteLink({
  link,
  name,
  email,
  businessName,
}: {
  link: string;
  name: string;
  email: string;
  businessName: string;
}) {
  const t = useCopy();
  const values = { name, business: businessName, product: BRAND.name, link };
  const subject = format(t.email.staffInviteSubject, values);
  const body = format(t.email.staffInviteBody, values);
  const mailto = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return (
    <div className="flex flex-col gap-2">
      <code className="bg-paper text-ink rounded-control px-2 py-1 text-sm [overflow-wrap:anywhere]">
        {link}
      </code>
      <div className="flex flex-wrap gap-2">
        <CopyButton text={link} label={t.setup.team.copyLink} />
        <a
          href={mailto}
          className="rounded-control border-border bg-card hover:bg-paper flex min-h-11 items-center border px-4 font-semibold"
        >
          {t.staff.inviteModal.openEmail}
        </a>
      </div>
    </div>
  );
}
