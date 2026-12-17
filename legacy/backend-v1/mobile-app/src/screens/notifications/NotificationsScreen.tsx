// src/screens/notifications/NotificationsScreen.tsx
import React from 'react';
import {
  View, Text, StyleSheet, FlatList,
  TouchableOpacity, RefreshControl,
} from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { formatDistanceToNow, parseISO } from 'date-fns';
import { notificationsAPI } from '../../services/api';
import { Colors, Spacing, Typography, Radius } from '../../theme';

export default function NotificationsScreen({ navigation }: any) {
  const queryClient = useQueryClient();

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['notifications'],
    queryFn:  () => notificationsAPI.getAll(),
  });

  const markAllMutation = useMutation({
    mutationFn: () => notificationsAPI.markAllRead(),
    onSuccess:  () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationsAPI.markRead(id),
    onSuccess:  () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const notifications = data?.data?.notifications || [];
  const unreadCount   = notifications.filter((n: any) => !n.is_read).length;

  const handlePress = (notif: any) => {
    if (!notif.is_read) markReadMutation.mutate(notif.id);
    if (notif.appointment_id) {
      navigation.navigate('AppointmentDetail', { id: notif.appointment_id });
    }
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={22} color={Colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>Notifications</Text>
        {unreadCount > 0 && (
          <TouchableOpacity onPress={() => markAllMutation.mutate()}>
            <Text style={styles.markAll}>Mark all read</Text>
          </TouchableOpacity>
        )}
      </View>

      <FlatList
        data={notifications}
        keyExtractor={(n: any) => n.id}
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refetch} tintColor={Colors.primary} />}
        contentContainerStyle={styles.list}
        ListEmptyComponent={() => (
          <View style={styles.empty}>
            <Ionicons name="notifications-off-outline" size={48} color={Colors.textMuted} />
            <Text style={styles.emptyText}>No notifications yet</Text>
            <Text style={styles.emptySubtext}>New booking requests will appear here</Text>
          </View>
        )}
        renderItem={({ item: notif }) => (
          <TouchableOpacity
            style={[styles.notifCard, !notif.is_read && styles.notifCardUnread]}
            onPress={() => handlePress(notif)}
            activeOpacity={0.8}
          >
            <View style={[styles.notifDot, notif.is_read && styles.notifDotRead]} />
            <View style={styles.notifIcon}>
              <Ionicons
                name={notif.is_read ? 'calendar-outline' : 'calendar'}
                size={22}
                color={notif.is_read ? Colors.textMuted : Colors.primary}
              />
            </View>
            <View style={styles.notifContent}>
              <Text style={[styles.notifTitle, notif.is_read && styles.textRead]}>
                {notif.title}
              </Text>
              <Text style={styles.notifBody} numberOfLines={2}>{notif.body}</Text>
              <Text style={styles.notifTime}>
                {formatDistanceToNow(parseISO(notif.created_at), { addSuffix: true })}
              </Text>
            </View>
            {notif.appointment_id && (
              <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
            )}
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container:        { flex: 1, backgroundColor: Colors.bg },
  header:           {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: Spacing.lg, borderBottomWidth: 1, borderColor: Colors.border,
  },
  title:            { fontSize: Typography.lg, fontFamily: Typography.fontBold, color: Colors.textPrimary },
  markAll:          { fontSize: Typography.sm, color: Colors.primary, fontFamily: Typography.fontMedium },
  list:             { padding: Spacing.md, paddingBottom: Spacing.xxl },
  notifCard:        {
    flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm,
    backgroundColor: Colors.bgCard, borderRadius: Radius.md, padding: Spacing.md,
    marginBottom: Spacing.sm, borderWidth: 1, borderColor: Colors.border,
  },
  notifCardUnread:  { borderColor: Colors.primary + '44', backgroundColor: Colors.primary + '08' },
  notifDot:         {
    width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.primary,
    marginTop: 6, flexShrink: 0,
  },
  notifDotRead:     { backgroundColor: 'transparent' },
  notifIcon:        {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: Colors.bgElevated, alignItems: 'center', justifyContent: 'center',
  },
  notifContent:     { flex: 1 },
  notifTitle:       { fontSize: Typography.sm, fontFamily: Typography.fontSemiBold, color: Colors.textPrimary },
  notifBody:        { fontSize: Typography.xs, color: Colors.textSecondary, marginTop: 2, lineHeight: 16 },
  notifTime:        { fontSize: 11, color: Colors.textMuted, marginTop: 4 },
  textRead:         { color: Colors.textSecondary },
  empty:            { flex: 1, alignItems: 'center', paddingTop: Spacing.xxl * 2 },
  emptyText:        { fontSize: Typography.md, color: Colors.textSecondary, fontFamily: Typography.fontSemiBold, marginTop: Spacing.md },
  emptySubtext:     { fontSize: Typography.sm, color: Colors.textMuted, marginTop: 4 },
});
