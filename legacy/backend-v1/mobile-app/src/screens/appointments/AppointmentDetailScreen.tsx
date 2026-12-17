// src/screens/appointments/AppointmentDetailScreen.tsx
import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, Modal, TextInput,
} from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { format, parseISO } from 'date-fns';
import Toast from 'react-native-toast-message';
import { appointmentsAPI } from '../../services/api';
import { Button, Card, Badge } from '../../components/common';
import { Colors, Spacing, Typography, Radius } from '../../theme';

const statusColors: Record<string, string> = {
  pending:   Colors.warning,
  accepted:  Colors.success,
  declined:  Colors.error,
  cancelled: Colors.textMuted,
};

export default function AppointmentDetailScreen({ route, navigation }: any) {
  const { id } = route.params;
  const queryClient = useQueryClient();
  const [noteModal, setNoteModal] = useState<'accept' | 'decline' | null>(null);
  const [note, setNote] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['appointment', id],
    queryFn:  () => appointmentsAPI.getAppointment(id),
  });
  const appt = data?.data?.appointment;

  const acceptMutation = useMutation({
    mutationFn: ({ owner_note }: any) => appointmentsAPI.accept(id, owner_note),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
      queryClient.invalidateQueries({ queryKey: ['appointment', id] });
      Toast.show({ type: 'success', text1: '✅ Appointment accepted', text2: 'Confirmation email sent to customer' });
      setNoteModal(null);
      navigation.goBack();
    },
    onError: () => Toast.show({ type: 'error', text1: 'Failed to accept' }),
  });

  const declineMutation = useMutation({
    mutationFn: ({ owner_note }: any) => appointmentsAPI.decline(id, owner_note),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
      Toast.show({ type: 'info', text1: 'Appointment declined' });
      setNoteModal(null);
      navigation.goBack();
    },
    onError: () => Toast.show({ type: 'error', text1: 'Failed to decline' }),
  });

  const handleAction = () => {
    if (noteModal === 'accept') acceptMutation.mutate({ owner_note: note });
    if (noteModal === 'decline') declineMutation.mutate({ owner_note: note });
  };

  if (isLoading || !appt) {
    return <View style={styles.loading}><Text style={styles.loadingText}>Loading...</Text></View>;
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Back */}
      <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back}>
        <Ionicons name="arrow-back" size={22} color={Colors.textPrimary} />
        <Text style={styles.backText}>Back</Text>
      </TouchableOpacity>

      {/* Status badge */}
      <View style={styles.statusRow}>
        <Text style={styles.title}>Booking Request</Text>
        <Badge label={appt.status.toUpperCase()} color={statusColors[appt.status]} />
      </View>

      {/* Customer Card */}
      <Card style={styles.customerCard}>
        <View style={styles.avatarRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{appt.customer?.name?.[0]?.toUpperCase()}</Text>
          </View>
          <View>
            <Text style={styles.customerName}>{appt.customer?.name}</Text>
            <Text style={styles.customerSub}>Customer</Text>
          </View>
        </View>

        <View style={styles.detailRow}>
          <Ionicons name="call-outline" size={16} color={Colors.textMuted} />
          <Text style={styles.detailText}>{appt.customer?.phone}</Text>
        </View>
        <View style={styles.detailRow}>
          <Ionicons name="mail-outline" size={16} color={Colors.textMuted} />
          <Text style={styles.detailText}>{appt.customer?.email}</Text>
        </View>
      </Card>

      {/* Booking Details */}
      <Card style={styles.detailCard}>
        <Text style={styles.cardTitle}>Appointment Details</Text>
        <View style={styles.detailRow}>
          <Ionicons name="calendar-outline" size={16} color={Colors.primary} />
          <Text style={styles.detailText}>
            {format(parseISO(appt.slot?.slot_datetime), 'EEEE, MMMM d yyyy')}
          </Text>
        </View>
        <View style={styles.detailRow}>
          <Ionicons name="time-outline" size={16} color={Colors.primary} />
          <Text style={styles.detailText}>
            {format(parseISO(appt.slot?.slot_datetime), 'h:mm a')}
            {appt.slot?.duration_mins && ` · ${appt.slot.duration_mins} mins`}
          </Text>
        </View>

        {appt.note && (
          <View style={styles.noteBox}>
            <Text style={styles.noteLabel}>Customer note</Text>
            <Text style={styles.noteText}>{appt.note}</Text>
          </View>
        )}

        {appt.owner_note && (
          <View style={[styles.noteBox, { borderColor: Colors.success + '44' }]}>
            <Text style={[styles.noteLabel, { color: Colors.success }]}>Your note</Text>
            <Text style={styles.noteText}>{appt.owner_note}</Text>
          </View>
        )}
      </Card>

      {/* Actions — only for pending */}
      {appt.status === 'pending' && (
        <View style={styles.actions}>
          <Button
            title="✓ Accept Appointment"
            onPress={() => setNoteModal('accept')}
            variant="primary"
            style={{ marginBottom: Spacing.sm }}
          />
          <Button
            title="✗ Decline"
            onPress={() => setNoteModal('decline')}
            variant="danger"
          />
        </View>
      )}

      {/* Note Modal */}
      <Modal
        visible={noteModal !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setNoteModal(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {noteModal === 'accept' ? '✅ Accept Appointment' : '❌ Decline Appointment'}
            </Text>
            <Text style={styles.modalSubtitle}>Add an optional note for the customer</Text>

            <TextInput
              style={styles.noteInput}
              placeholder="e.g. Please arrive 5 mins early"
              placeholderTextColor={Colors.textMuted}
              value={note}
              onChangeText={setNote}
              multiline
              numberOfLines={3}
            />

            <View style={styles.modalActions}>
              <Button
                title="Cancel"
                variant="ghost"
                onPress={() => { setNoteModal(null); setNote(''); }}
                style={{ flex: 1, marginRight: Spacing.sm }}
              />
              <Button
                title={noteModal === 'accept' ? 'Confirm' : 'Decline'}
                variant={noteModal === 'accept' ? 'primary' : 'danger'}
                onPress={handleAction}
                loading={acceptMutation.isPending || declineMutation.isPending}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: Colors.bg },
  content:      { padding: Spacing.lg, paddingBottom: Spacing.xxl },
  loading:      { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.bg },
  loadingText:  { color: Colors.textSecondary },
  back:         { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: Spacing.lg },
  backText:     { color: Colors.textPrimary, fontSize: Typography.base },
  statusRow:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.md },
  title:        { fontSize: Typography.xl, fontFamily: Typography.fontBold, color: Colors.textPrimary },
  customerCard: { marginBottom: Spacing.md },
  avatarRow:    { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, marginBottom: Spacing.md },
  avatar:       {
    width: 52, height: 52, borderRadius: 26,
    backgroundColor: Colors.primary + '33', alignItems: 'center', justifyContent: 'center',
  },
  avatarText:   { fontSize: Typography.xl, fontFamily: Typography.fontBold, color: Colors.primary },
  customerName: { fontSize: Typography.md, fontFamily: Typography.fontSemiBold, color: Colors.textPrimary },
  customerSub:  { fontSize: Typography.xs, color: Colors.textSecondary },
  detailCard:   { marginBottom: Spacing.md },
  cardTitle:    { fontSize: Typography.base, fontFamily: Typography.fontSemiBold, color: Colors.textPrimary, marginBottom: Spacing.sm },
  detailRow:    { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.xs },
  detailText:   { fontSize: Typography.sm, color: Colors.textSecondary, fontFamily: Typography.fontRegular },
  noteBox:      {
    marginTop: Spacing.sm, padding: Spacing.sm, borderRadius: Radius.sm,
    backgroundColor: Colors.bgElevated, borderLeftWidth: 3, borderColor: Colors.primary + '66',
  },
  noteLabel:    { fontSize: Typography.xs, color: Colors.primary, fontFamily: Typography.fontSemiBold, marginBottom: 4 },
  noteText:     { fontSize: Typography.sm, color: Colors.textSecondary },
  actions:      { marginTop: Spacing.lg },
  modalOverlay: {
    flex: 1, backgroundColor: Colors.overlay,
    justifyContent: 'flex-end',
  },
  modalCard:    {
    backgroundColor: Colors.bgCard, borderTopLeftRadius: Radius.xl, borderTopRightRadius: Radius.xl,
    padding: Spacing.lg, borderTopWidth: 1, borderColor: Colors.border,
  },
  modalTitle:   { fontSize: Typography.lg, fontFamily: Typography.fontBold, color: Colors.textPrimary, marginBottom: 4 },
  modalSubtitle:{ fontSize: Typography.sm, color: Colors.textSecondary, marginBottom: Spacing.md },
  noteInput:    {
    backgroundColor: Colors.bgInput, borderRadius: Radius.md, borderWidth: 1,
    borderColor: Colors.border, padding: Spacing.md, color: Colors.textPrimary,
    fontSize: Typography.base, height: 80, textAlignVertical: 'top', marginBottom: Spacing.md,
  },
  modalActions: { flexDirection: 'row' },
});
