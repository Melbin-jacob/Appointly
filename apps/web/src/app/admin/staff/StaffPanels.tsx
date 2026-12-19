'use client';

import { type Invite, queryKeys, type Staff } from '@appointly/shared';
import { en, format } from '@appointly/shared/copy';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { ApiErrorNotice } from '@/components/admin/ApiErrorNotice';
import { InviteLink } from '@/components/admin/InviteLink';
import { InviteModal } from '@/components/admin/InviteModal';
import { StaffAvatar } from '@/components/admin/StaffAvatar';
import { StaffFormModal } from '@/components/admin/StaffFormModal';
import { useActiveBusiness } from '@/components/shell/ActiveBusiness';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api-client';
import { hoursSummary } from '@/lib/staff';

type Modal = { kind: 'invite' } | { kind: 'add' } | { kind: 'edit'; staff: Staff } | null;

/** PRD §2.3 staff page: team list, add/edit (with photo), invites (resend/revoke), remove access. */
export function StaffPanels() {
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
          {format(en.staff.summary, { active: active.length, invited: pending.length })}
        </p>
        {isOwner ? (
          <>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setModal({ kind: 'add' });
              }}
            >
              {en.staff.add}
            </Button>
            <Button
              type="button"
              onClick={() => {
                setModal({ kind: 'invite' });
              }}
            >
              {en.staff.invite}
            </Button>
          </>
        ) : null}
      </div>
      <p role="status" className="text-success font-semibold empty:hidden">
        {status}
      </p>
      <ApiErrorNotice
        error={staff.error ?? invites.error}
        onRetry={() => {
          void staff.refetch();
          if (isOwner) void invites.refetch();
        }}
      />

      <section aria-labelledby="team-title" className="flex flex-col gap-2">
        <h2 id="team-title" className="text-xl">
          {en.staff.teamLabel}
        </h2>
        {staff.isPending ? (
          <p className="text-ink-3">{en.common.loading}</p>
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
                  setStatus(en.staff.removed);
                }}
              />
            ))}
          </ul>
        )}
      </section>

      {isOwner ? (
        <section aria-labelledby="invites-title" className="flex flex-col gap-2">
          <h2 id="invites-title" className="text-xl">
            {en.staff.invitesLabel}
          </h2>
          {invites.isPending ? (
            <p className="text-ink-3">{en.common.loading}</p>
          ) : pending.length === 0 ? (
            <p className="text-ink-3">{en.staff.empty}</p>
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
            {en.staff.formerLabel}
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
  const hours = hoursSummary(staff.schedule) ?? en.staff.hoursShop;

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
            {staff.hasLogin ? en.staff.activeChip : en.staff.listedChip}
          </p>
        </div>
      </div>
      {canManage ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={onEdit}
            aria-label={format(en.staff.editLabel, { name: staff.displayName })}
          >
            {en.staff.edit}
          </Button>
          {isSelf ? null : (
            <TwoTapButton
              label={en.staff.removeAccess}
              ariaLabel={format(en.staff.removeLabel, { name: staff.displayName })}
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
  const qc = useQueryClient();
  const invitesKey = queryKeys.invites(businessId);
  const resend = useMutation({
    mutationFn: () => api.call('invites.resend', { params: { id: invite.id }, businessId }),
    onSuccess: () => {
      onStatus(format(en.staff.resent, { name: invite.name }));
      return qc.invalidateQueries({ queryKey: invitesKey });
    },
  });
  const revoke = useMutation({
    mutationFn: () => api.call('invites.revoke', { params: { id: invite.id }, businessId }),
    onSuccess: () => {
      onStatus(en.staff.revoked);
      return qc.invalidateQueries({ queryKey: invitesKey });
    },
  });
  const expires = new Intl.DateTimeFormat('en-CA', { dateStyle: 'medium', timeZone }).format(
    new Date(invite.expiresAt),
  );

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
            {en.staff.invitePending} · {format(en.staff.inviteExpires, { date: expires })}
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
            aria-label={format(en.staff.resendLabel, { name: invite.name })}
          >
            {en.staff.resend}
          </Button>
          <Button
            type="button"
            variant="danger"
            disabled={resend.isPending || revoke.isPending}
            onClick={() => {
              revoke.mutate();
            }}
            aria-label={format(en.staff.revokeLabel, { name: invite.name })}
          >
            {en.staff.revoke}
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

const ARM_MS = 4000;

/** PRD §5.4 two-tap destructive action: first tap arms ("Tap again to confirm"), second confirms. */
function TwoTapButton({
  label,
  ariaLabel,
  disabled,
  onConfirm,
}: {
  label: string;
  ariaLabel: string;
  disabled: boolean;
  onConfirm: () => void;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => {
      setArmed(false);
    }, ARM_MS);
    return () => {
      window.clearTimeout(t);
    };
  }, [armed]);
  return (
    <Button
      type="button"
      variant="danger"
      disabled={disabled}
      aria-label={armed ? undefined : ariaLabel}
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else setArmed(true);
      }}
    >
      <span aria-live="polite">{armed ? en.staff.confirmRemove : label}</span>
    </Button>
  );
}
