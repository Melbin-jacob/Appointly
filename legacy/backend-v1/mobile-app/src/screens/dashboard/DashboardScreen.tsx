'use client';
// src/screens/dashboard/DashboardScreen.tsx  [i18n version]
import React from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  RefreshControl, TouchableOpacity,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { format, isToday, isTomorrow, parseISO } from 'date-fns';
import { appointmentsAPI } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { Card, Badge, StarRating } from '../../components/common';
import { Colors, Spacing, Typography, Radius } from '../../theme';
import { useTranslation } from '../../i18n';

const statusColors: Record<string, string> = {
  pending:  Colors.warning,
  accepted: Colors.success,
  declined: Colors.error,
  cancelled: Colors.textMuted,
};

export default function DashboardScreen({ navigation }: any) {
  const { business } = useAuthStore();
  const { t, isRTL } = useTranslation();

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['appointments', 'upcoming'],
    queryFn:  () => appointmentsAPI.getMyAppointments({ status: 'pending' }),
    refetchInterval: 30000,
  });

  const { data: todayData } = useQuery({
    queryKey: ['appointments', 'today'],
    queryFn:  () => appointmentsAPI.getMyAppointments({
      date: format(new Date(), 'yyyy-MM-dd'),
    }),
  });

  const appointments  = data?.data?.appointments || [];
  const todayAppts    = todayData?.data?.appointments || [];
  const trialDaysLeft = business?.subscription_status === 'trialing'
    ? Math.max(0, Math.ceil((new Date(business.trial_ends_at).getTime() - Date.now()) / 86400000))
    : null;

  const formatSlotLabel = (datetime: string) => {
    const d = parseISO(datetime);
    if (isToday(d))    return `${t('dashboard.today')} ${format(d, 'h:mm a')}`;
    if (isTomorrow(d)) return `${t('common.optional') === 'optional' ? 'Tomorrow' : ''} ${format(d, 'h:mm a')}`;
    return format(d, 'EEE d MMM, h:mm a');
  };

  const getGreeting = () => {
    const h = new Date().getHours();
    if (h < 12) return t('dashboard.greetingMorning');
    if (h < 17) return t('dashboard.greetingAfternoon');
    return t('dashboard.greetingEvening');
  };

  const getTrialText = () => {
    if (trialDaysLeft === 0) return t('dashboard.trialEndsToday');
    if (trialDaysLeft === 1) return t('dashboard.trialDaysLeft', { count: 1 });
    return t('dashboard.trialDaysLeft', { count: trialDaysLeft ?? 0 });
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refetch} tintColor={Colors.primary} />}
    >
      {/* Header */}
      <View style={[styles.header, isRTL && styles.rowReverse]}>
        <View>
          <Text style={[styles.greeting, isRTL && styles.textRight]}>{getGreeting()},</Text>
          <Text style={[styles.businessName, isRTL && styles.textRight]}>{business?.business_name}</Text>
        </View>
        <TouchableOpacity
          onPress={() => navigation.navigate('Notifications')}
          style={styles.notifBtn}
        >
          <Ionicons name="notifications-outline" size={24} color={Colors.textPrimary} />
          {appointments.length > 0 && <View style={styles.notifDot} />}
        </TouchableOpacity>
      </View>

      {/* Trial Banner */}
      {trialDaysLeft !== null && trialDaysLeft <= 7 && (
        <TouchableOpacity
          onPress={() => navigation.navigate('Billing')}
          style={[styles.trialBanner, isRTL && styles.rowReverse]}
        >
          <Ionicons name="warning-outline" size={16} color={Colors.warning} />
          <Text style={[styles.trialText, isRTL && styles.textRight]}>
            {trialDaysLeft === 0 ? t('dashboard.trialExpired') : getTrialText()}
          </Text>
          <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={14} color={Colors.warning} />
        </TouchableOpacity>
      )}

      {/* Stats Row */}
      <View style={styles.statsRow}>
        <Card style={styles.statCard}>
          <Text style={styles.statNumber}>{todayAppts.length}</Text>
          <Text style={styles.statLabel}>{t('dashboard.today')}</Text>
        </Card>
        <Card style={styles.statCard}>
          <Text style={styles.statNumber}>{appointments.length}</Text>
          <Text style={styles.statLabel}>{t('dashboard.pending')}</Text>
        </Card>
        <Card style={[styles.statCard, { alignItems: 'center' }]}>
          <Text style={styles.statNumber}>{business?.avg_rating?.toFixed(1) || '—'}</Text>
          <StarRating rating={Math.round(business?.avg_rating || 0)} size={10} />
        </Card>
      </View>

      {/* Quick Actions */}
      <Text style={[styles.sectionTitle, isRTL && styles.textRight]}>{t('dashboard.quickActions')}</Text>
      <View style={styles.actionsRow}>
        {[
          { icon: 'time-outline',     label: t('dashboard.manageSlots'),   screen: 'Slots' },
          { icon: 'person-outline',   label: t('dashboard.myProfile'),     screen: 'Profile' },
          { icon: 'settings-outline', label: t('settings.title'),          screen: 'Settings' },
          { icon: 'card-outline',     label: t('dashboard.billing'),       screen: 'Billing' },
        ].map((action) => (
          <TouchableOpacity
            key={action.screen}
            style={styles.actionCard}
            onPress={() => navigation.navigate(action.screen)}
          >
            <View style={styles.actionIcon}>
              <Ionicons name={action.icon as any} size={22} color={Colors.primary} />
            </View>
            <Text style={styles.actionLabel}>{action.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Pending Appointments */}
      <View style={[styles.sectionHeader, isRTL && styles.rowReverse]}>
        <Text style={[styles.sectionTitle, isRTL && styles.textRight]}>{t('dashboard.pendingRequests')}</Text>
        <TouchableOpacity onPress={() => navigation.navigate('Appointments')}>
          <Text style={styles.seeAll}>{t('common.seeAll')}</Text>
        </TouchableOpacity>
      </View>

      {appointments.length === 0 ? (
        <Card style={styles.emptyCard}>
          <Ionicons name="calendar-outline" size={40} color={Colors.textMuted} />
          <Text style={styles.emptyText}>{t('dashboard.noBookings')}</Text>
          <Text style={styles.emptySubtext}>{t('dashboard.newBookingsHere')}</Text>
        </Card>
      ) : (
        appointments.slice(0, 5).map((appt: any) => (
          <Card
            key={appt.id}
            style={styles.apptCard}
            onPress={() => navigation.navigate('AppointmentDetail', { id: appt.id })}
          >
            <View style={[styles.apptRow, isRTL && styles.rowReverse]}>
              <View style={styles.apptAvatar}>
                <Text style={styles.apptAvatarText}>
                  {appt.customer?.name?.[0]?.toUpperCase() || '?'}
                </Text>
              </View>
              <View style={styles.apptInfo}>
                <Text style={[styles.apptName, isRTL && styles.textRight]}>{appt.customer?.name}</Text>
                <Text style={[styles.apptTime, isRTL && styles.textRight]}>{formatSlotLabel(appt.slot?.slot_datetime)}</Text>
                {appt.note && (
                  <Text style={[styles.apptNote, isRTL && styles.textRight]} numberOfLines={1}>📝 {appt.note}</Text>
                )}
              </View>
              <Badge
                label={t(`appointments.status.${appt.status}`)}
                color={statusColors[appt.status]}
              />
            </View>
          </Card>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: Colors.bg },
  content:      { padding: Spacing.lg, paddingBottom: Spacing.xxl },
  header:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: Spacing.lg },
  rowReverse:   { flexDirection: 'row-reverse' },
  textRight:    { textAlign: 'right' },
  greeting:     { fontSize: Typography.sm, color: Colors.textSecondary },
  businessName: { fontSize: Typography.xl, fontFamily: Typography.fontBold, color: Colors.textPrimary },
  notifBtn:     { padding: Spacing.xs, position: 'relative' },
  notifDot:     { position: 'absolute', top: 6, right: 6, width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.error },
  trialBanner:  { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, backgroundColor: Colors.warning + '15', borderRadius: Radius.md, borderWidth: 1, borderColor: Colors.warning + '44', padding: Spacing.sm, marginBottom: Spacing.md },
  trialText:    { flex: 1, fontSize: Typography.xs, color: Colors.warning, fontFamily: Typography.fontMedium },
  statsRow:     { flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.lg },
  statCard:     { flex: 1, alignItems: 'center', paddingVertical: Spacing.md },
  statNumber:   { fontSize: Typography.xl, fontFamily: Typography.fontBold, color: Colors.textPrimary },
  statLabel:    { fontSize: Typography.xs, color: Colors.textSecondary, marginTop: 2 },
  sectionTitle: { fontSize: Typography.md, fontFamily: Typography.fontSemiBold, color: Colors.textPrimary, marginBottom: Spacing.sm },
  sectionHeader:{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.sm },
  seeAll:       { fontSize: Typography.sm, color: Colors.primary, fontFamily: Typography.fontMedium },
  actionsRow:   { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginBottom: Spacing.lg },
  actionCard:   { width: '47%', backgroundColor: Colors.bgCard, borderRadius: Radius.lg, padding: Spacing.md, alignItems: 'center', borderWidth: 1, borderColor: Colors.border },
  actionIcon:   { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.primary + '22', alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.xs },
  actionLabel:  { fontSize: Typography.xs, color: Colors.textSecondary, fontFamily: Typography.fontMedium, textAlign: 'center' },
  emptyCard:    { alignItems: 'center', paddingVertical: Spacing.xl },
  emptyText:    { fontSize: Typography.md, color: Colors.textSecondary, fontFamily: Typography.fontSemiBold, marginTop: Spacing.sm },
  emptySubtext: { fontSize: Typography.sm, color: Colors.textMuted, marginTop: 4 },
  apptCard:     { marginBottom: Spacing.sm },
  apptRow:      { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  apptAvatar:   { width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.primary + '33', alignItems: 'center', justifyContent: 'center' },
  apptAvatarText:{ fontSize: Typography.md, color: Colors.primary, fontFamily: Typography.fontBold },
  apptInfo:     { flex: 1 },
  apptName:     { fontSize: Typography.base, fontFamily: Typography.fontSemiBold, color: Colors.textPrimary },
  apptTime:     { fontSize: Typography.xs, color: Colors.textSecondary, marginTop: 2 },
  apptNote:     { fontSize: Typography.xs, color: Colors.textMuted, marginTop: 2 },
});
