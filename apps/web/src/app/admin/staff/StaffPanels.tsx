'use client';

import { type Invite, queryKeys, type Staff } from '@appointly/shared';
import { hoursSummary } from '@appointly/shared';
import { format, plural } from '@appointly/shared/copy';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { InviteLink } from '@/components/admin/InviteLink';
import { InviteModal } from '@/components/admin/InviteModal';
import { StaffAvatar } from '@/components/admin/StaffAvatar';
import { StaffFormModal } from '@/components/admin/StaffFormModal';
import { useActiveBusiness } from '@/components/shell/ActiveBusiness';
import { Button } from '@/components/ui/button';
import { TwoTapButton } from '@/components/ui/TwoTapButton';
import { api } from '@/lib/api-client';
import { useCopy } from '@/lib/i18n/client';
import { dateFmt } from '@/lib/i18n/intl';

type Modal = { kind: 'invite' } | { kind: 'add' } | { kind: 'edit'; staff: Staff } | null;

/** PRD §2.3 staff page: team list, add/edit (with photo), invites (resend/revoke), remove access. */
export function StaffPanels() {
  const t = useCopy();
  const { businessId, name: businessName, role, staffId, timezone } = useActiveBusiness();
  const isOwner = role === 'owner';
  const [modal, setModal] = useState<Modal>(null);
  const [status, setStatus] = useState('');

  const staff = useQuery({
    queryKey: queryKeys.staff(businessId),
    queryFn: ({ signal }) => api.call('staff.list', { businessId, signal }),
  });
  const invites = useQuery({
    queryKey: queryKeys.invites(businessId),
    queryFn: ({ signal }) => api.call('invites.list', { businessId, signal }),
    enabled: isOwner,
  });

  const all = staff.data?.items ?? [];
  const active = all.filter((s) => s.isActive);
  const former = all.filter((s) => !s.isActive);
  const pending = (invites.data?.items ?? []).filter((i) => i.status === 'pending');

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-ink-2 w-full font-semibold sm:w-auto sm:flex-1">
          {`${plural(t.locale, t.staff.summaryActive, active.length)} · ${plural(t.locale, t.staff.summaryInvited, pending.length)}`}
        </p>
        {isOwner ? (
          <>
            <Link
              href="/admin/staff/preview"
              className="rounded-control border-border bg-card hover:bg-paper flex min-h-11 items-center border px-4 font-semibold"
            >
              {t.portal.preview.open}
            </Link>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setModal({ kind: 'add' });
              }}
            >
              {t.staff.add}
            </Button>
            <Button
              type="button"
              onClick={() => {
                setModal({ kind: 'invite' });
              }}
            >
              {t.staff.invite}
            </Button>
          </>
        ) : null}
      </div>
      <p role="status" className="text-success font-semibold empty:hidden">
        {status}
      </p>
      <ApiErrorNotice error={staff.error ?? invites.error} retry />

      <section aria-labelledby="team-title" className="flex flex-col gap-2">
        <h2 id="team-title" className="text-xl">
          {t.staff.teamLabel}
        </h2>
        {staff.isPending ? (
          <p className="text-ink-3">{t.common.loading}</p>
        ) : (
          <ul aria-labelledby="team-title" className="flex flex-col gap-2">
            {active.map((s) => (
              <StaffRow
                key={s.id}
                staff={s}
                businessId={businessId}
                canManage={isOwner}
                isSelf={s.id === staffId}
                onEdit={() => {
                  setModal({ kind: 'edit', staff: s });
                }}
                onRemoved={() => {
                  setStatus(t.staff.removed);
                }}
              />
            ))}
          </ul>
        )}
      </section>

      {isOwner ? (
        <section aria-labelledby="invites-title" className="flex flex-col gap-2">
          <h2 id="invites-title" className="text-xl">
            {t.staff.invitesLabel}
          </h2>
          {invites.isPending ? (
            <p className="text-ink-3">{t.common.loading}</p>
          ) : pending.length === 0 ? (
            <p className="text-ink-3">{t.staff.empty}</p>
          ) : (
            <ul aria-labelledby="invites-title" className="flex flex-col gap-2">
              {pending.map((i) => (
                <InviteRow
                  key={i.id}
                  invite={i}
                  businessId={businessId}
                  businessName={businessName}
                  timeZone={timezone}
                  onStatus={setStatus}
                />
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {former.length > 0 ? (
        <section aria-labelledby="former-title" className="flex flex-col gap-2">
          <h2 id="former-title" className="text-ink-2 text-lg">
            {t.staff.formerLabel}
          </h2>
          <ul aria-labelledby="former-title" className="text-ink-3 flex flex-col gap-1">
            {former.map((s) => (
              <li key={s.id} className="[overflow-wrap:anywhere]">
                {s.displayName}
                {s.role ? ` · ${s.role}` : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {modal?.kind === 'invite' ? (
        <InviteModal
          businessId={businessId}
          businessName={businessName}
          onClose={() => {
            setModal(null);
          }}
        />
      ) : modal?.kind === 'add' ? (
        <StaffFormModal
          businessId={businessId}
          onClose={() => {
            setModal(null);
          }}
        />
      ) : modal?.kind === 'edit' ? (
        <StaffFormModal
          businessId={businessId}
          staff={modal.staff}
          onClose={() => {
            setModal(null);
          }}
        />
      ) : null}
    </div>
  );
}

function StaffRow({
  staff,
  businessId,
  canManage,
  isSelf,
  onEdit,
  onRemoved,
}: {
  staff: Staff;
  businessId: string;
  canManage: boolean;
  isSelf: boolean;
  onEdit: () => void;
  onRemoved: () => void;
}) {
  const t = useCopy();
  const qc = useQueryClient();
  const remove = useMutation({
    mutationFn: () => api.call('staff.remove', { params: { id: staff.id }, businessId }),
    onSuccess: async () => {
      onRemoved();
      // Removing a member reassigns/cancels their future work server-side: refresh what shows it.
      await Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.staff(businessId) }),
        qc.invalidateQueries({ queryKey: queryKeys.appointments(businessId) }),
      ]);
    },
  });
  const hours = hoursSummary(staff.schedule, t.locale) ?? t.staff.hoursShop;

  return (
    <li className="rounded-card border-border bg-card flex flex-col gap-3 border p-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <StaffAvatar name={staff.displayName} color={staff.color} photoUrl={staff.photoUrl} />
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <p className="font-semibold">
            {staff.displayName}
            {staff.role ? <span className="text-ink-3 font-normal"> · {staff.role}</span> : null}
          </p>
          <p className="text-ink-3 text-sm">{hours}</p>
          <p className={`text-sm ${staff.hasLogin ? 'text-success' : 'text-ink-3'}`}>
            {staff.hasLogin ? t.staff.activeChip : t.staff.listedChip}
          </p>
        </div>
      </div>
      {canManage ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={onEdit}
            aria-label={format(t.staff.editLabel, { name: staff.displayName })}
          >
            {t.staff.edit}
          </Button>
          {isSelf ? null : (
            <TwoTapButton
              label={t.staff.removeAccess}
              ariaLabel={format(t.staff.removeLabel, { name: staff.displayName })}
              disabled={remove.isPending}
              onConfirm={() => {
                remove.mutate();
              }}
            />
          )}
        </div>
      ) : null}
      {remove.error ? (
        <div className="w-full">
          <ApiErrorNotice error={remove.error} />
        </div>
      ) : null}
    </li>
  );
}

function InviteRow({
  invite,
  businessId,
  businessName,
  timeZone,
  onStatus,
}: {
  invite: Invite;
  businessId: string;
  businessName: string;
  timeZone: string;
  onStatus: (s: string) => void;
}) {
  const t = useCopy();
  const qc = useQueryClient();
  const invitesKey = queryKeys.invites(businessId);
  const resend = useMutation({
    mutationFn: () => api.call('invites.resend', { params: { id: invite.id }, businessId }),
    onSuccess: () => {
      onStatus(format(t.staff.resent, { name: invite.name }));
      return qc.invalidateQueries({ queryKey: invitesKey });
    },
  });
  const revoke = useMutation({
    mutationFn: () => api.call('invites.revoke', { params: { id: invite.id }, businessId }),
    onSuccess: () => {
      onStatus(t.staff.revoked);
      return qc.invalidateQueries({ queryKey: invitesKey });
    },
  });
  const expires = dateFmt(t.locale, { dateStyle: 'medium', timeZone }).format(new Date(invite.expiresAt));

  return (
    <li className="rounded-card border-border bg-card flex flex-col gap-3 border p-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <p className="font-semibold">
            {invite.name}
            {invite.role ? <span className="text-ink-3 font-normal"> · {invite.role}</span> : null}
          </p>
          <p className="text-ink-3 text-sm">{invite.email}</p>
          <p className="text-amber text-sm">
            {t.staff.invitePending} · {format(t.staff.inviteExpires, { date: expires })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="ghost"
            disabled={resend.isPending || revoke.isPending}
            onClick={() => {
              resend.mutate();
            }}
            aria-label={format(t.staff.resendLabel, { name: invite.name })}
          >
            {t.staff.resend}
          </Button>
          <Button
            type="button"
            variant="danger"
            disabled={resend.isPending || revoke.isPending}
            onClick={() => {
              revoke.mutate();
            }}
            aria-label={format(t.staff.revokeLabel, { name: invite.name })}
          >
            {t.staff.revoke}
          </Button>
        </div>
      </div>
      {resend.data ? (
        <InviteLink
          link={resend.data.link}
          name={invite.name}
          email={invite.email}
          businessName={businessName}
        />
      ) : null}
      <ApiErrorNotice error={resend.error ?? revoke.error} />
    </li>
  );
}
