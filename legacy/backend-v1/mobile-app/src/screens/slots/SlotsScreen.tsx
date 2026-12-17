// src/screens/slots/SlotsScreen.tsx
import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, FlatList, Alert,
} from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Calendar } from 'react-native-calendars';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import { Ionicons } from '@expo/vector-icons';
import { format, parseISO, isBefore } from 'date-fns';
import Toast from 'react-native-toast-message';
import { slotsAPI } from '../../services/api';
import { Card, Button, Badge } from '../../components/common';
import { Colors, Spacing, Typography, Radius } from '../../theme';

export default function SlotsScreen() {
  const queryClient = useQueryClient();
  const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [duration, setDuration] = useState(30);

  const { data, isLoading } = useQuery({
    queryKey: ['slots'],
    queryFn:  () => slotsAPI.getMySlots(),
  });

  const slots = data?.data?.slots || [];

  // Build marked dates for calendar
  const markedDates = slots.reduce((acc: any, slot: any) => {
    const d = format(parseISO(slot.slot_datetime), 'yyyy-MM-dd');
    if (!acc[d]) acc[d] = { dots: [], marked: true };
    acc[d].dots.push({ color: slot.is_booked ? Colors.error : slot.is_blocked ? Colors.textMuted : Colors.success });
    return acc;
  }, {
    [selectedDate]: { selected: true, selectedColor: Colors.primary },
  });

  const slotsForDate = slots.filter((s: any) =>
    format(parseISO(s.slot_datetime), 'yyyy-MM-dd') === selectedDate
  ).sort((a: any, b: any) => a.slot_datetime.localeCompare(b.slot_datetime));

  const createMutation = useMutation({
    mutationFn: (datetime: Date) => slotsAPI.createSlots([{
      slot_datetime: datetime.toISOString(),
      duration_mins: duration,
    }]),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['slots'] });
      Toast.show({ type: 'success', text1: 'Slot added!' });
    },
    onError: (err: any) => Toast.show({
      type: 'error',
      text1: err?.response?.data?.error || 'Failed to create slot',
    }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => slotsAPI.deleteSlot(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['slots'] });
      Toast.show({ type: 'success', text1: 'Slot removed' });
    },
  });

  const blockMutation = useMutation({
    mutationFn: (id: string) => slotsAPI.toggleBlock(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['slots'] }),
  });

  const onTimePicked = (date: Date) => {
    setShowTimePicker(false);
    // Set to selected calendar date
    const [year, month, day] = selectedDate.split('-').map(Number);
    const combined = new Date(year, month - 1, day, date.getHours(), date.getMinutes(), 0);
    if (isBefore(combined, new Date())) {
      Toast.show({ type: 'error', text1: 'Cannot add a slot in the past' });
      return;
    }
    createMutation.mutate(combined);
  };

  const confirmDelete = (id: string) => {
    Alert.alert('Delete slot?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteMutation.mutate(id) },
    ]);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.pageTitle}>Manage Time Slots</Text>

      {/* Duration selector */}
      <Card style={styles.durationCard}>
        <Text style={styles.durationLabel}>Slot duration</Text>
        <View style={styles.durationRow}>
          {[15, 30, 45, 60].map((d) => (
            <TouchableOpacity
              key={d}
              style={[styles.durationChip, duration === d && styles.durationChipActive]}
              onPress={() => setDuration(d)}
            >
              <Text style={[styles.durationChipText, duration === d && styles.durationChipTextActive]}>
                {d}m
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </Card>

      {/* Calendar */}
      <Card style={styles.calendarCard}>
        <Calendar
          current={selectedDate}
          onDayPress={(day: any) => setSelectedDate(day.dateString)}
          markingType="multi-dot"
          markedDates={markedDates}
          theme={{
            backgroundColor:          Colors.bgCard,
            calendarBackground:       Colors.bgCard,
            textSectionTitleColor:    Colors.textSecondary,
            selectedDayBackgroundColor: Colors.primary,
            selectedDayTextColor:     Colors.white,
            todayTextColor:           Colors.primary,
            dayTextColor:             Colors.textPrimary,
            textDisabledColor:        Colors.textMuted,
            arrowColor:               Colors.primary,
            monthTextColor:           Colors.textPrimary,
            textDayFontFamily:        Typography.fontRegular,
            textMonthFontFamily:      Typography.fontBold,
          }}
          minDate={format(new Date(), 'yyyy-MM-dd')}
        />
      </Card>

      {/* Add slot button */}
      <Button
        title={`+ Add slot on ${format(new Date(selectedDate + 'T12:00:00'), 'MMM d')}`}
        onPress={() => setShowTimePicker(true)}
        loading={createMutation.isPending}
        style={{ marginBottom: Spacing.md }}
      />

      {/* Slots for selected date */}
      <Text style={styles.slotsTitle}>
        Slots for {format(new Date(selectedDate + 'T12:00:00'), 'EEEE, MMM d')}
      </Text>

      {slotsForDate.length === 0 ? (
        <Card style={styles.emptyCard}>
          <Ionicons name="time-outline" size={32} color={Colors.textMuted} />
          <Text style={styles.emptyText}>No slots on this day</Text>
          <Text style={styles.emptySubtext}>Tap the button above to add one</Text>
        </Card>
      ) : (
        slotsForDate.map((slot: any) => (
          <Card key={slot.id} style={styles.slotCard}>
            <View style={styles.slotRow}>
              <View>
                <Text style={styles.slotTime}>
                  {format(parseISO(slot.slot_datetime), 'h:mm a')}
                </Text>
                <Text style={styles.slotDuration}>{slot.duration_mins} mins</Text>
              </View>
              <Badge
                label={slot.is_booked ? 'BOOKED' : slot.is_blocked ? 'BLOCKED' : 'AVAILABLE'}
                color={slot.is_booked ? Colors.error : slot.is_blocked ? Colors.textMuted : Colors.success}
              />
              {!slot.is_booked && (
                <View style={styles.slotActions}>
                  <TouchableOpacity
                    onPress={() => blockMutation.mutate(slot.id)}
                    style={styles.iconBtn}
                  >
                    <Ionicons
                      name={slot.is_blocked ? 'lock-open-outline' : 'lock-closed-outline'}
                      size={18} color={Colors.warning}
                    />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => confirmDelete(slot.id)}
                    style={styles.iconBtn}
                  >
                    <Ionicons name="trash-outline" size={18} color={Colors.error} />
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </Card>
        ))
      )}

      <DateTimePickerModal
        isVisible={showTimePicker}
        mode="time"
        onConfirm={onTimePicked}
        onCancel={() => setShowTimePicker(false)}
        minuteInterval={15}
        isDarkModeEnabled
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container:          { flex: 1, backgroundColor: Colors.bg },
  content:            { padding: Spacing.lg, paddingBottom: Spacing.xxl },
  pageTitle:          { fontSize: Typography.xl, fontFamily: Typography.fontBold, color: Colors.textPrimary, marginBottom: Spacing.md },
  durationCard:       { marginBottom: Spacing.md },
  durationLabel:      { fontSize: Typography.sm, color: Colors.textSecondary, marginBottom: Spacing.sm, fontFamily: Typography.fontMedium },
  durationRow:        { flexDirection: 'row', gap: Spacing.sm },
  durationChip:       {
    paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs,
    borderRadius: Radius.full, borderWidth: 1.5, borderColor: Colors.border,
  },
  durationChipActive: { backgroundColor: Colors.primary + '22', borderColor: Colors.primary },
  durationChipText:   { fontSize: Typography.sm, color: Colors.textSecondary, fontFamily: Typography.fontMedium },
  durationChipTextActive: { color: Colors.primary },
  calendarCard:       { marginBottom: Spacing.md, padding: 0, overflow: 'hidden' },
  slotsTitle:         { fontSize: Typography.base, fontFamily: Typography.fontSemiBold, color: Colors.textPrimary, marginBottom: Spacing.sm },
  emptyCard:          { alignItems: 'center', paddingVertical: Spacing.xl },
  emptyText:          { fontSize: Typography.md, color: Colors.textSecondary, fontFamily: Typography.fontSemiBold, marginTop: Spacing.sm },
  emptySubtext:       { fontSize: Typography.xs, color: Colors.textMuted, marginTop: 4 },
  slotCard:           { marginBottom: Spacing.sm },
  slotRow:            { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  slotTime:           { fontSize: Typography.md, fontFamily: Typography.fontSemiBold, color: Colors.textPrimary },
  slotDuration:       { fontSize: Typography.xs, color: Colors.textMuted },
  slotActions:        { flexDirection: 'row', gap: Spacing.xs },
  iconBtn:            { padding: Spacing.xs },
});
