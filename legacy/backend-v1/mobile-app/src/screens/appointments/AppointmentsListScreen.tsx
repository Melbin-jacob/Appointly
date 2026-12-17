// src/screens/appointments/AppointmentsListScreen.tsx
import React, { useState } from 'react';
import {
  View, Text, StyleSheet, FlatList,
  TouchableOpacity, RefreshControl,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { format, parseISO } from 'date-fns';
import { appointmentsAPI } from '../../services/api';
import { Card, Badge } from '../../components/common';
import { Colors, Spacing, Typography, Radius } from '../../theme';

const FILTERS = ['all', 'pending', 'accepted', 'declined'];

const statusColors: Record<string, string> = {
  pending:  Colors.warning,
  accepted: Colors.success,
  declined: Colors.error,
  cancelled: Colors.textMuted,
};

export default function AppointmentsListScreen({ navigation }: any) {
  const [filter, setFilter] = useState('all');

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['appointments', filter],
    queryFn:  () => appointmentsAPI.getMyAppointments(filter !== 'all' ? { status: filter } : {}),
    refetchInterval: 30000,
  });

  const appointments = data?.data?.appointments || [];

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Appointments</Text>

      {/* Filter tabs */}
      <View style={styles.filters}>
        {FILTERS.map((f) => (
          <TouchableOpacity
            key={f}
            style={[styles.filterChip, filter === f && styles.filterChipActive]}
            onPress={() => setFilter(f)}
          >
            <Text style={[styles.filterText, filter === f && styles.filterTextActive]}>
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <FlatList
        data={appointments}
        keyExtractor={(a: any) => a.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refetch} tintColor={Colors.primary} />}
        ListEmptyComponent={() => (
          <View style={styles.empty}>
            <Ionicons name="calendar-outline" size={48} color={Colors.textMuted} />
            <Text style={styles.emptyText}>No {filter !== 'all' ? filter : ''} appointments</Text>
          </View>
        )}
        renderItem={({ item: appt }) => (
          <Card
            style={styles.apptCard}
            onPress={() => navigation.navigate('AppointmentDetail', { id: appt.id })}
          >
            <View style={styles.apptRow}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{appt.customer?.name?.[0]?.toUpperCase()}</Text>
              </View>
              <View style={styles.apptInfo}>
                <Text style={styles.customerName}>{appt.customer?.name}</Text>
                <Text style={styles.slotTime}>
                  {format(parseISO(appt.slot?.slot_datetime), 'EEE d MMM · h:mm a')}
                </Text>
                {appt.note && (
                  <Text style={styles.note} numberOfLines={1}>📝 {appt.note}</Text>
                )}
              </View>
              <View style={styles.right}>
                <Badge label={appt.status} color={statusColors[appt.status]} />
                <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} style={{ marginTop: 6 }} />
              </View>
            </View>
          </Card>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: Colors.bg },
  title:        { fontSize: Typography.xl, fontFamily: Typography.fontBold, color: Colors.textPrimary, padding: Spacing.lg, paddingBottom: 0 },
  filters:      { flexDirection: 'row', gap: Spacing.sm, padding: Spacing.md },
  filterChip:   {
    paddingHorizontal: Spacing.md, paddingVertical: 6,
    borderRadius: Radius.full, borderWidth: 1.5, borderColor: Colors.border,
  },
  filterChipActive: { backgroundColor: Colors.primary + '22', borderColor: Colors.primary },
  filterText:   { fontSize: Typography.xs, color: Colors.textSecondary, fontFamily: Typography.fontMedium },
  filterTextActive: { color: Colors.primary },
  list:         { padding: Spacing.md, paddingBottom: Spacing.xxl },
  apptCard:     { marginBottom: Spacing.sm },
  apptRow:      { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  avatar:       {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: Colors.primary + '33', alignItems: 'center', justifyContent: 'center',
  },
  avatarText:   { fontSize: Typography.md, fontFamily: Typography.fontBold, color: Colors.primary },
  apptInfo:     { flex: 1 },
  customerName: { fontSize: Typography.base, fontFamily: Typography.fontSemiBold, color: Colors.textPrimary },
  slotTime:     { fontSize: Typography.xs, color: Colors.textSecondary, marginTop: 2 },
  note:         { fontSize: Typography.xs, color: Colors.textMuted, marginTop: 2 },
  right:        { alignItems: 'flex-end' },
  empty:        { alignItems: 'center', paddingTop: Spacing.xxl * 2 },
  emptyText:    { fontSize: Typography.md, color: Colors.textSecondary, fontFamily: Typography.fontSemiBold, marginTop: Spacing.md },
});
