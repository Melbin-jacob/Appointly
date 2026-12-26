import { ApiError, clientTagSchema, intlLocale, queryKeys } from '@appointly/shared';
import { format, reliabilityText, translateValidation } from '@appointly/shared/copy';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native';

import { ErrorNotice, StatusPill } from '@/components/appointments';
import { Body, Button, Field, Screen } from '@/components/ui';
import { useActiveBusiness, useBusinessLookups } from '@/hooks/use-business';
import { api } from '@/lib/api';
import { useCopy } from '@/providers/locale';
import { useTheme } from '@/theme';

function Section({ title, children }: { title: string; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <Text accessibilityRole="header" style={{ color: theme.colors.ink, fontSize: 18, fontWeight: '700' }}>
        {title}
      </Text>
      {children}
    </View>
  );
}

/**
 * Client detail (web `ClientDetail`, PRD §5.2): contact, reliability figures, tags, online-booking block, team
 * notes, recent bookings (tap to open). Each change refetches the client and every client list. Owner screen:
 * the server checks the role for tags and blocking.
 */
export default function ClientScreen() {
  const t = useCopy();
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { businessId, timezone } = useActiveBusiness();
  const lookups = useBusinessLookups(businessId);
  const qc = useQueryClient();
  const client = useQuery({
    queryKey: queryKeys.client(businessId, id),
    queryFn: ({ signal }) => api.call('clients.get', { params: { id }, businessId, signal }),
    retry: (n, err) => !(err instanceof ApiError && err.code === 'NOT_FOUND') && n < 2,
  });
  const onSuccess = () => qc.invalidateQueries({ queryKey: queryKeys.clients(businessId) });
  const [tag, setTag] = useState('');
  const [tagError, setTagError] = useState<string | undefined>();
  const [note, setNote] = useState('');
  const [blocking, setBlocking] = useState(false);
  const [reason, setReason] = useState('');
  const setTags = useMutation({
    mutationFn: (tags: string[]) =>
      api.call('clients.setTags', { params: { id }, body: { tags }, businessId }),
    onSuccess,
  });
  const addNote = useMutation({
    mutationFn: (text: string) =>
      api.call('clients.addNote', { params: { id }, body: { note: text }, businessId }),
    onSuccess: async () => {
      setNote('');
      await onSuccess();
    },
  });
  const block = useMutation({
    mutationFn: () =>
      api.call('clients.block', {
        params: { id },
        body: reason.trim() ? { reason: reason.trim() } : {},
        businessId,
      }),
    onSuccess: async () => {
      setBlocking(false);
      setReason('');
      await onSuccess();
    },
  });
  const unblock = useMutation({
    mutationFn: () => api.call('clients.unblock', { params: { id }, businessId }),
    onSuccess,
  });

  const back = (
    <Button
      variant="ghost"
      label={t.clients.backToList}
      onPress={() => {
        router.back();
      }}
    />
  );
  if (!client.data) {
    const missing = client.error instanceof ApiError && client.error.code === 'NOT_FOUND';
    return (
      <Screen title={t.clients.title}>
        {missing ? (
          <Body>{t.clients.notFound}</Body>
        ) : client.error ? (
          <ErrorNotice error={client.error} retry={() => void client.refetch()} />
        ) : (
          <ActivityIndicator />
        )}
        {back}
      </Screen>
    );
  }

  const c = client.data.client;
  const r = c.reliability;
  const loc = intlLocale(t.locale);
  const day = new Intl.DateTimeFormat(loc, { dateStyle: 'medium', timeZone: timezone });
  const when = new Intl.DateTimeFormat(loc, { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone });
  const badge = reliabilityText(r, t);
  const link = (href: string, text: string) => (
    <Pressable
      accessibilityRole="link"
      onPress={() => void Linking.openURL(href)}
      style={{ minHeight: 44, justifyContent: 'center' }}
    >
      <Text style={{ color: theme.colors['gold-text'], fontSize: 16, textDecorationLine: 'underline' }}>
        {text}
      </Text>
    </Pressable>
  );
  const addTag = () => {
    const parsed = clientTagSchema.safeParse(tag);
    if (!parsed.success) {
      setTagError(translateValidation(t, parsed.error.issues[0]?.message));
      return;
    }
    setTagError(undefined);
    if (!c.tags.includes(parsed.data)) setTags.mutate([...c.tags, parsed.data]);
    setTag('');
  };

  return (
    <Screen title={c.name}>
      {badge || c.isBlocked ? (
        <Text
          style={{ color: r.badge === 'red' ? theme.colors.rose : theme.colors['ink-2'], fontWeight: '700' }}
        >
          {[badge, c.isBlocked ? t.clients.blocked : null].filter(Boolean).join(' · ')}
        </Text>
      ) : null}

      <Section title={t.clients.contact}>
        {c.phone ? link(`tel:${c.phone}`, c.phone) : null}
        {c.email ? link(`mailto:${c.email}`, c.email) : null}
        {!c.phone && !c.email ? <Body>{t.clients.noContact}</Body> : null}
      </Section>

      <Section title={t.clients.stats.label}>
        <Body>
          {[
            `${t.clients.stats.visits}: ${String(r.total)}`,
            `${t.clients.stats.noShows}: ${String(r.noShows)}`,
            `${t.clients.stats.noShowRate}: ${String(r.noShowRate)}%`,
            `${t.clients.stats.lateCancels}: ${String(r.lateCancels)}`,
            `${t.clients.stats.lastVisit}: ${r.lastVisit ? day.format(new Date(r.lastVisit)) : t.clients.stats.never}`,
          ].join('\n')}
        </Body>
      </Section>

      <Section title={t.clients.tags}>
        {c.tags.length === 0 ? <Body>{t.clients.tagsEmpty}</Body> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {c.tags.map((x) => (
            <Pressable
              key={x}
              accessibilityRole="button"
              accessibilityLabel={format(t.clients.removeTag, { tag: x })}
              disabled={setTags.isPending}
              onPress={() => {
                setTags.mutate(c.tags.filter((y) => y !== x));
              }}
              style={{
                minHeight: 44,
                justifyContent: 'center',
                paddingHorizontal: 12,
                borderRadius: 22,
                backgroundColor: theme.colors['gold-lt'],
              }}
            >
              <Text style={{ color: theme.colors.ink }}>{x} ✕</Text>
            </Pressable>
          ))}
        </View>
        <Field
          label={t.clients.newTag}
          value={tag}
          maxLength={40}
          error={tagError}
          onChangeText={setTag}
          onSubmitEditing={addTag}
        />
        <Button variant="ghost" label={t.clients.addTag} busy={setTags.isPending} onPress={addTag} />
        <ErrorNotice error={setTags.error} />
      </Section>

      <Section title={t.clients.block.title}>
        {c.isBlocked ? (
          <>
            <Body>
              {c.blockedReason
                ? format(t.clients.block.blockedReason, { reason: c.blockedReason })
                : t.clients.block.blocked}
            </Body>
            <Button
              variant="ghost"
              label={t.clients.block.unblock}
              busy={unblock.isPending}
              onPress={() => {
                unblock.mutate();
              }}
            />
            <ErrorNotice error={unblock.error} />
          </>
        ) : (
          <>
            <Body>{t.clients.block.intro}</Body>
            {blocking ? (
              <>
                <Field
                  label={t.clients.block.reason}
                  value={reason}
                  maxLength={500}
                  onChangeText={setReason}
                />
                <Button
                  label={t.clients.block.confirm}
                  busy={block.isPending}
                  onPress={() => {
                    block.mutate();
                  }}
                />
                <Button
                  variant="ghost"
                  label={t.clients.block.back}
                  onPress={() => {
                    setBlocking(false);
                  }}
                />
              </>
            ) : (
              <Button
                variant="ghost"
                label={t.clients.block.open}
                onPress={() => {
                  setBlocking(true);
                }}
              />
            )}
            <ErrorNotice error={block.error} />
          </>
        )}
      </Section>

      <Section title={t.clients.notes}>
        <Body>{t.clients.notesHint}</Body>
        <Field label={t.clients.newNote} value={note} maxLength={2000} multiline onChangeText={setNote} />
        <Button
          variant="ghost"
          label={t.clients.addNote}
          busy={addNote.isPending}
          onPress={() => {
            if (note.trim()) addNote.mutate(note.trim());
          }}
        />
        <ErrorNotice error={addNote.error} />
        {c.notes.length === 0 ? <Body>{t.clients.notesEmpty}</Body> : null}
        {c.notes.map((n) => (
          <View
            key={n.id}
            style={{
              padding: 10,
              borderRadius: theme.radius.control,
              backgroundColor: theme.colors.card,
              gap: 2,
            }}
          >
            <Text style={{ color: theme.colors.ink }}>{n.note}</Text>
            <Text style={{ color: theme.colors['ink-3'], fontSize: 12 }}>
              {when.format(new Date(n.createdAt))}
            </Text>
          </View>
        ))}
      </Section>

      <Section title={t.clients.history}>
        {c.recent.length === 0 ? <Body>{t.clients.historyEmpty}</Body> : null}
        {c.recent.map((a) => (
          <Pressable
            key={a.id}
            accessibilityRole="link"
            onPress={() => {
              router.push(`/booking/${a.id}`);
            }}
            style={{
              minHeight: 44,
              paddingVertical: 8,
              borderBottomWidth: 1,
              borderColor: theme.colors.border,
              gap: 4,
            }}
          >
            <Text style={{ color: theme.colors.ink, fontWeight: '700' }}>
              {when.format(new Date(a.start))}
            </Text>
            <Text style={{ color: theme.colors['ink-2'] }}>
              {`${lookups.serviceName(a.serviceId) ?? t.dashboard.unknownService} · ${
                lookups.staff(a.staffId)?.name ?? t.dashboard.unknownStaff
              }`}
            </Text>
            <StatusPill status={a.status} />
          </Pressable>
        ))}
      </Section>
      {back}
    </Screen>
  );
}
