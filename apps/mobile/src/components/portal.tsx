import { intlLocale, type PendingRequest, type PortalPart, type PortalSource } from '@appointly/shared';
import { format, warningText } from '@appointly/shared/copy';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, type ReactNode, useContext, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { AppointmentRow, ErrorNotice } from '@/components/appointments';
import { Body, Button, Notice } from '@/components/ui';
import type { Lookups } from '@/hooks/use-business';
import { useCopy } from '@/providers/locale';
import { useTheme } from '@/theme';

interface Portal {
  source: PortalSource;
  timeZone: string;
  status: string;
  /** Announce a result on the portal's status line (the PRD's toasts). */
  say: (message: string) => void;
}

const Ctx = createContext<Portal | null>(null);

/**
 * The staff portal on mobile (web `PortalContext`): every staff screen reads and writes through `source` —
 * `liveSource` for a signed-in staff member, `previewSource` for the owner's preview (sample data, no writes).
 */
export function PortalProvider({
  source,
  timeZone,
  children,
}: {
  source: PortalSource;
  timeZone: string;
  children: ReactNode;
}) {
  const [status, say] = useState('');
  const value = useMemo(() => ({ source, timeZone, status, say }), [source, timeZone, status]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePortal(): Portal {
  const v = useContext(Ctx);
  if (!v) throw new Error('usePortal must be used inside <PortalProvider>');
  return v;
}

type Reader<T> = (source: PortalSource) => (signal?: AbortSignal) => Promise<T>;

/** Read one part through the source (preview sample data never goes stale). */
export function usePortalQuery<T>(part: PortalPart, read: Reader<T>) {
  const { source } = usePortal();
  return useQuery({
    queryKey: source.key(part),
    queryFn: ({ signal }) => read(source)(signal),
    ...(source.preview ? { staleTime: Infinity } : {}),
  });
}

/** A write through the source: live refreshes what it touched; preview saves nothing and says so. */
export function usePortalWrite<V>(
  part: PortalPart,
  write: (source: PortalSource, vars: V) => Promise<unknown>,
  message: (vars: V) => string,
) {
  const t = useCopy();
  const { source, say } = usePortal();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: V) => write(source, vars),
    onSuccess: async (_, vars) => {
      await Promise.all(source.affected(part).map((queryKey) => qc.invalidateQueries({ queryKey })));
      say(source.preview ? `${message(vars)} ${t.portal.preview.notSaved}` : message(vars));
    },
  });
}

/** The status line, shown at the top of each staff screen. */
export function PortalStatus() {
  const { status } = usePortal();
  return status ? <Notice tone="success">{status}</Notice> : null;
}

/** Service names for booking rows; no staff chip (it's always the viewer). */
function useServiceLookups(): Lookups {
  const services = usePortalQuery('services', (s) => s.services);
  return useMemo(() => {
    const names = new Map((services.data ?? []).map((s) => [s.id, s.name]));
    return { serviceName: (id) => names.get(id), staff: () => undefined };
  }, [services.data]);
}

function Heading({ title, intro }: { title: string; intro: string }) {
  const theme = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <Text accessibilityRole="header" style={{ color: theme.colors.ink, fontSize: 20, fontWeight: '700' }}>
        {title}
      </Text>
      <Body>{intro}</Body>
    </View>
  );
}

const useWhen = () => {
  const t = useCopy();
  const { timeZone } = usePortal();
  const fmt = new Intl.DateTimeFormat(intlLocale(t.locale), {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone,
  });
  return (iso: string) => fmt.format(new Date(iso));
};

/** Requests addressed to me (web `RequestsTab`, PRD §2.3): accept / decline with warnings, then booking updates. */
export function RequestsPanel() {
  const t = useCopy();
  const theme = useTheme();
  const { timeZone } = usePortal();
  const pending = usePortalQuery('pending', (s) => s.pending);
  const updates = usePortalQuery('updates', (s) => s.updates);
  const lookups = useServiceLookups();
  const when = useWhen();
  return (
    <>
      <Heading title={t.portal.requests.title} intro={t.portal.requests.intro} />
      <ErrorNotice error={pending.error} retry={() => void pending.refetch()} />
      {pending.isPending ? (
        <ActivityIndicator />
      ) : (pending.data ?? []).length === 0 ? (
        <Body>{t.portal.requests.empty}</Body>
      ) : (
        <View>
          {(pending.data ?? []).map((r) => (
            <AppointmentRow
              key={r.id}
              appt={r}
              timeZone={timeZone}
              lookups={lookups}
              showDate
              actions={<Decision request={r} />}
            />
          ))}
        </View>
      )}

      <Heading title={t.portal.updates.title} intro={t.portal.updates.intro} />
      <ErrorNotice error={updates.error} retry={() => void updates.refetch()} />
      {updates.isPending ? (
        <ActivityIndicator />
      ) : (updates.data ?? []).length === 0 ? (
        <Body>{t.portal.updates.empty}</Body>
      ) : (
        (updates.data ?? []).map((a) => (
          <Text key={a.id} style={{ color: theme.colors['ink-2'] }}>
            <Text
              style={{
                color: a.status === 'declined' ? theme.colors.rose : theme.colors.success,
                fontWeight: '700',
              }}
            >
              {a.status === 'declined' ? t.portal.updates.declined : t.portal.updates.accepted}
            </Text>
            {` · ${a.client.name} · ${lookups.serviceName(a.serviceId) ?? t.dashboard.unknownService} · ${when(a.start)}`}
          </Text>
        ))
      )}
    </>
  );
}

function Decision({ request }: { request: PendingRequest }) {
  const t = useCopy();
  const theme = useTheme();
  const when = useWhen();
  const at = when(request.start);
  const decide = usePortalWrite(
    'pending',
    (s, accepted: boolean) => s.decide(request.id, accepted),
    (accepted) => (accepted ? t.portal.requests.accepted : t.portal.requests.declined),
  );
  return (
    <View style={{ gap: 6 }}>
      {request.note ? (
        <Text style={{ color: theme.colors['ink-2'], fontStyle: 'italic' }}>“{request.note}”</Text>
      ) : null}
      {request.availabilityWarning ? (
        <Text
          style={{
            color: theme.colors.ink,
            backgroundColor: theme.colors['amber-bg'],
            padding: 6,
            fontWeight: '700',
          }}
        >
          {warningText(request.availabilityWarning, t)}
        </Text>
      ) : null}
      {request.holdExpiresAt ? (
        <Text style={{ color: theme.colors['ink-3'], fontSize: 12 }}>
          {format(t.portal.requests.hold, { when: when(request.holdExpiresAt) })}
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button
            label={t.portal.requests.accept}
            accessibilityLabel={format(t.portal.requests.acceptLabel, {
              client: request.client.name,
              when: at,
            })}
            busy={decide.isPending}
            onPress={() => {
              decide.mutate(true);
            }}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            variant="ghost"
            label={t.portal.requests.decline}
            accessibilityLabel={format(t.portal.requests.declineLabel, {
              client: request.client.name,
              when: at,
            })}
            busy={decide.isPending}
            onPress={() => {
              decide.mutate(false);
            }}
          />
        </View>
      </View>
      <ErrorNotice error={decide.error} />
    </View>
  );
}

/** My confirmed bookings, soonest first (web `AppointmentsTab`). */
export function AppointmentsPanel() {
  const t = useCopy();
  const { timeZone } = usePortal();
  const upcoming = usePortalQuery('upcoming', (s) => s.upcoming);
  const lookups = useServiceLookups();
  const items = upcoming.data ?? [];
  return (
    <>
      <Heading title={t.portal.appointments.title} intro={t.portal.appointments.intro} />
      <ErrorNotice error={upcoming.error} retry={() => void upcoming.refetch()} />
      {upcoming.isPending ? (
        <ActivityIndicator />
      ) : items.length === 0 ? (
        <Body>{t.portal.appointments.empty}</Body>
      ) : (
        <View>
          {items.map((a) => (
            <AppointmentRow key={a.id} appt={a} timeZone={timeZone} lookups={lookups} showDate />
          ))}
        </View>
      )}
    </>
  );
}

/**
 * Show-up prompt (web `ShowUpCard`, PRD §2.3): from start + 5 min the assigned staff member is asked "Did
 * <Client> show up?" with ✓ / ✕, one booking at a time.
 */
export function ShowUpCard() {
  const t = useCopy();
  const theme = useTheme();
  const { timeZone } = usePortal();
  const due = usePortalQuery('showUpDue', (s) => s.showUpDue);
  // Answered here: hidden at once (live data drops it on refresh; the preview never changes).
  const [answered, setAnswered] = useState<readonly string[]>([]);
  const next = (due.data ?? []).find((d) => !answered.includes(d.id));
  const answer = usePortalWrite(
    'showUpDue',
    (s, v: { id: string; client: string; showed: boolean }) => s.showUp(v.id, v.showed),
    (v) => format(v.showed ? t.portal.showUp.showed : t.portal.showUp.noShow, { client: v.client }),
  );
  if (!next) return null;
  const time = new Intl.DateTimeFormat(intlLocale(t.locale), { timeStyle: 'short', timeZone }).format(
    new Date(next.startsAt),
  );
  const reply = (showed: boolean) => {
    answer.mutate(
      { id: next.id, client: next.clientName, showed },
      {
        onSuccess: () => {
          setAnswered((a) => [...a, next.id]);
        },
      },
    );
  };
  const round = (bg: string) => ({
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: bg,
    opacity: answer.isPending ? 0.5 : 1,
  });
  return (
    <View
      accessibilityLabel={t.portal.showUp.label}
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 12,
        padding: 12,
        borderWidth: 2,
        borderColor: theme.colors.gold,
        borderRadius: theme.radius.card,
        backgroundColor: theme.colors.card,
      }}
    >
      <View style={{ flex: 1, minWidth: 160 }}>
        <Text style={{ color: theme.colors.ink, fontWeight: '700' }}>
          {format(t.portal.showUp.question, { client: next.clientName })}
        </Text>
        <Text style={{ color: theme.colors['ink-3'] }}>{format(t.portal.showUp.when, { time })}</Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={format(t.portal.showUp.yesLabel, { client: next.clientName })}
        disabled={answer.isPending}
        onPress={() => {
          reply(true);
        }}
        style={round(theme.colors.success)}
      >
        <Text style={{ color: theme.colors['on-success'], fontSize: 20, fontWeight: '700' }}>
          {t.portal.showUp.yes}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={format(t.portal.showUp.noLabel, { client: next.clientName })}
        disabled={answer.isPending}
        onPress={() => {
          reply(false);
        }}
        style={round(theme.colors.rose)}
      >
        <Text style={{ color: theme.colors['on-rose'], fontSize: 20, fontWeight: '700' }}>
          {t.portal.showUp.no}
        </Text>
      </Pressable>
      {answer.error ? (
        <View style={{ width: '100%' }}>
          <ErrorNotice error={answer.error} />
        </View>
      ) : null}
    </View>
  );
}
