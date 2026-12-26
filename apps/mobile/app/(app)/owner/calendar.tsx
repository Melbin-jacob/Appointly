import {
  addDaysIso,
  buildCalendarGrid,
  type GridChip,
  intlLocale,
  mondayOf,
  queryKeys,
  zonedParts,
} from '@appointly/shared';
import { format, plural } from '@appointly/shared/copy';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ErrorNotice } from '@/components/appointments';
import { Body, Button, Screen } from '@/components/ui';
import { useActiveBusiness } from '@/hooks/use-business';
import { api } from '@/lib/api';
import { useCopy } from '@/providers/locale';
import { useTheme } from '@/theme';

const COL = 112;
const TIME_COL = 64;
const utc = (date: string) => new Date(`${date}T12:00:00Z`);

/**
 * Week calendar (web `CalendarPanels`, PRD §5.2): the shared `buildCalendarGrid` rows per slot, a column per open
 * day, chips named after the staff member in their colour (dashed = pending), shaded = closed, "↳ Name" while a
 * booking continues. Scrolls sideways; a chip opens the booking.
 * shortcut: week buttons only, no mini month to jump far; add one if owners ask.
 */
export default function Calendar() {
  const t = useCopy();
  const theme = useTheme();
  const { businessId, timezone } = useActiveBusiness();
  const loc = intlLocale(t.locale);
  const [today] = useState(() => zonedParts(new Date(), timezone).date);
  const [weekStart, setWeekStart] = useState(() => mondayOf(today));

  const profile = useQuery({
    queryKey: queryKeys.business(businessId),
    queryFn: ({ signal }) => api.call('business.get', { businessId, signal }),
  });
  const week = useQuery({
    queryKey: queryKeys.calendarWeek(businessId, weekStart),
    queryFn: ({ signal }) => api.call('calendar.week', { query: { weekStart }, businessId, signal }),
  });
  const step = profile.data?.business.slotMinutes ?? 30;
  const grid = useMemo(
    () => (week.data ? buildCalendarGrid(week.data.days, step, timezone) : null),
    [week.data, step, timezone],
  );

  const weekDate = new Intl.DateTimeFormat(loc, { dateStyle: 'medium', timeZone: 'UTC' });
  const dayHead = new Intl.DateTimeFormat(loc, { weekday: 'short', day: 'numeric', timeZone: 'UTC' });
  const rowTime = new Intl.DateTimeFormat(loc, { timeStyle: 'short', timeZone: 'UTC' });
  const chipTime = new Intl.DateTimeFormat(loc, { timeStyle: 'short', timeZone: timezone });
  const chipLabel = (c: GridChip) =>
    format(c.pending ? t.calendar.chipPending : t.calendar.chipLabel, {
      staff: c.staffName,
      client: c.clientName,
      service: c.serviceName,
      time: chipTime.format(new Date(c.start)),
    });
  const tone = (color: string | null) => color ?? theme.colors.gold;
  const shade = { backgroundColor: theme.colors.paper };
  const line = { borderColor: theme.colors.border };

  return (
    <Screen title={t.shell.nav.calendar}>
      <Text
        accessibilityLiveRegion="polite"
        style={{ color: theme.colors.ink, fontSize: 18, fontWeight: '700' }}
      >
        {format(t.calendar.weekLabel, { date: weekDate.format(utc(weekStart)) })}
      </Text>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button
            variant="ghost"
            label="‹"
            accessibilityLabel={t.calendar.prevWeek}
            onPress={() => {
              setWeekStart(addDaysIso(weekStart, -7));
            }}
          />
        </View>
        <View style={styles.wide}>
          <Button
            variant="ghost"
            label={t.calendar.thisWeek}
            onPress={() => {
              setWeekStart(mondayOf(today));
            }}
          />
        </View>
        <View style={styles.flex}>
          <Button
            variant="ghost"
            label="›"
            accessibilityLabel={t.calendar.nextWeek}
            onPress={() => {
              setWeekStart(addDaysIso(weekStart, 7));
            }}
          />
        </View>
      </View>
      <Button
        label={t.bookingForm.open}
        onPress={() => {
          router.push('/booking/form');
        }}
      />

      {week.error ? (
        <ErrorNotice error={week.error} retry={() => void week.refetch()} />
      ) : !grid ? (
        <ActivityIndicator />
      ) : (
        <>
          <Body>
            {[
              plural(t.locale, t.calendar.count, grid.total),
              ...grid.staff.map((s) => `● ${s.name}`),
              format(t.calendar.legend, { slot: step }),
            ].join('  ·  ')}
          </Body>
          {grid.total === 0 ? <Body>{t.calendar.empty}</Body> : null}
          <ScrollView
            horizontal
            accessibilityLabel={format(t.calendar.gridCaption, { date: weekDate.format(utc(weekStart)) })}
            style={[
              styles.grid,
              line,
              { borderRadius: theme.radius.card, backgroundColor: theme.colors.card },
            ]}
          >
            <View>
              <View style={styles.line}>
                <Text style={[styles.time, { color: theme.colors['ink-3'] }]}>{t.calendar.time}</Text>
                {grid.days.map((d) => (
                  <View key={d.date} style={[styles.cell, line, d.hours.isOpen ? null : shade]}>
                    <Text
                      style={{
                        color: d.date === today ? theme.colors['gold-text'] : theme.colors.ink,
                        fontWeight: '700',
                      }}
                    >
                      {dayHead.format(utc(d.date))}
                    </Text>
                    {d.hours.note || !d.hours.isOpen ? (
                      <Text style={{ color: theme.colors['ink-3'], fontSize: 12 }}>
                        {d.hours.isOpen
                          ? d.hours.note
                          : d.hours.note
                            ? format(t.calendar.closedNote, { note: d.hours.note })
                            : t.calendar.closed}
                      </Text>
                    ) : null}
                  </View>
                ))}
              </View>
              {grid.rows.map((row) => (
                <View key={row.minute} style={styles.line}>
                  <Text
                    style={[
                      styles.time,
                      { color: row.minute % 60 ? theme.colors['ink-3'] : theme.colors['ink-2'] },
                    ]}
                  >
                    {rowTime.format(new Date(Date.UTC(2000, 0, 1, 0, row.minute)))}
                  </Text>
                  {row.cells.map((cell, i) => (
                    <View
                      key={grid.days[i]?.date ?? i}
                      style={[styles.cell, line, cell.closed ? shade : null]}
                    >
                      {cell.chips.map((c) => (
                        <Pressable
                          key={c.id}
                          accessibilityRole="button"
                          accessibilityLabel={chipLabel(c)}
                          onPress={() => {
                            router.push(`/booking/${c.id}`);
                          }}
                          style={[
                            styles.chip,
                            {
                              borderColor: tone(c.color),
                              borderStyle: c.pending ? 'dashed' : 'solid',
                              borderRadius: theme.radius.control,
                            },
                          ]}
                        >
                          <Text
                            numberOfLines={1}
                            style={{ color: theme.colors.ink, fontSize: 12, fontWeight: '700' }}
                          >
                            {c.staffName}
                          </Text>
                        </Pressable>
                      ))}
                      {cell.continues.map((c) => (
                        <Text
                          key={c.staffId}
                          numberOfLines={1}
                          accessibilityLabel={format(t.calendar.continuesLabel, { name: c.staffName })}
                          style={{
                            color: theme.colors['ink-2'],
                            fontSize: 12,
                            borderStartWidth: 3,
                            borderColor: tone(c.color),
                            paddingStart: 4,
                          }}
                        >
                          {format(t.calendar.continues, { name: c.staffName })}
                        </Text>
                      ))}
                    </View>
                  ))}
                </View>
              ))}
            </View>
          </ScrollView>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
  wide: { flex: 2 },
  grid: { borderWidth: 1 },
  line: { flexDirection: 'row' },
  time: { width: TIME_COL, padding: 6, fontSize: 12 },
  cell: { width: COL, borderStartWidth: 1, borderTopWidth: 1, padding: 4, gap: 4, minHeight: 36 },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    borderWidth: 1,
    borderStartWidth: 4,
    paddingHorizontal: 6,
  },
});
