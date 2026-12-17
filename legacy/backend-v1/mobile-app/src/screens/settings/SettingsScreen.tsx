// src/screens/settings/SettingsScreen.tsx
import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from '../../i18n';
import { useAuthStore } from '../../store/authStore';
import { Colors, Spacing, Typography, Radius } from '../../theme';

interface SettingRowProps {
  icon:     React.ReactNode;
  label:    string;
  value?:   string;
  onPress?: () => void;
  danger?:  boolean;
  badge?:   string;
}

function SettingRow({ icon, label, value, onPress, danger, badge }: SettingRowProps) {
  const { isRTL } = useTranslation();
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={!onPress}
      style={[styles.row, isRTL && styles.rowReverse]}
      activeOpacity={onPress ? 0.7 : 1}
    >
      <View style={[styles.rowIcon, danger && styles.rowIconDanger]}>{icon}</View>
      <View style={styles.rowContent}>
        <Text style={[styles.rowLabel, danger && styles.rowLabelDanger]}>{label}</Text>
        {value && <Text style={styles.rowValue}>{value}</Text>}
      </View>
      {badge && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      )}
      {onPress && (
        <Ionicons
          name={isRTL ? 'chevron-back' : 'chevron-forward'}
          size={16} color={Colors.textMuted}
        />
      )}
    </TouchableOpacity>
  );
}

function SectionHeader({ title }: { title: string }) {
  return <Text style={styles.sectionHeader}>{title.toUpperCase()}</Text>;
}

export default function SettingsScreen({ navigation }: any) {
  const { t, language, isRTL } = useTranslation();
  const { business, logout }   = useAuthStore();

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={[styles.pageTitle, isRTL && styles.textRight]}>{t('settings.title')}</Text>

      {/* Preferences */}
      <SectionHeader title={t('settings.title')} />
      <View style={styles.card}>
        <SettingRow
          icon={<Ionicons name="language-outline" size={18} color={Colors.primary} />}
          label={t('settings.language')}
          value={`${language.flag}  ${language.name}`}
          onPress={() => navigation.navigate('LanguageSelector')}
        />
      </View>

      {/* Account */}
      <SectionHeader title={t('settings.account')} />
      <View style={styles.card}>
        <SettingRow
          icon={<Ionicons name="person-outline" size={18} color={Colors.primary} />}
          label={t('profile.title')}
          onPress={() => navigation.navigate('Profile')}
        />
        <View style={styles.divider} />
        <SettingRow
          icon={<Ionicons name="card-outline" size={18} color={Colors.primary} />}
          label={t('billing.title')}
          value={business?.subscription_status === 'trialing' ? '🟡 Trial' : business?.subscription_status === 'active' ? '🟢 Active' : '🔴 Inactive'}
          onPress={() => navigation.navigate('Billing')}
        />
        <View style={styles.divider} />
        <SettingRow
          icon={<Ionicons name="share-outline" size={18} color={Colors.primary} />}
          label={t('dashboard.bookingLink')}
          onPress={() => navigation.navigate('ShareLink')}
        />
      </View>

      {/* Support */}
      <SectionHeader title={t('settings.support')} />
      <View style={styles.card}>
        <SettingRow
          icon={<Ionicons name="help-circle-outline" size={18} color={Colors.textSecondary} />}
          label={t('settings.support')}
          onPress={() => {}}
        />
        <View style={styles.divider} />
        <SettingRow
          icon={<Ionicons name="document-text-outline" size={18} color={Colors.textSecondary} />}
          label="Privacy Policy"
          onPress={() => {}}
        />
      </View>

      {/* App info */}
      <SectionHeader title={t('settings.version')} />
      <View style={styles.card}>
        <SettingRow
          icon={<Ionicons name="information-circle-outline" size={18} color={Colors.textMuted} />}
          label="Appointly"
          value="v1.0.0"
        />
      </View>

      {/* Sign out */}
      <View style={[styles.card, { marginTop: Spacing.sm }]}>
        <SettingRow
          icon={<Ionicons name="log-out-outline" size={18} color={Colors.error} />}
          label={t('profile.signOut')}
          onPress={logout}
          danger
        />
      </View>

      <Text style={styles.footer}>
        Appointly © {new Date().getFullYear()} · {language.flag} {language.name}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container:     { flex: 1, backgroundColor: Colors.bg },
  content:       { padding: Spacing.lg, paddingBottom: Spacing.xxl },
  pageTitle:     { fontSize: Typography.xxl, fontFamily: Typography.fontBold, color: Colors.textPrimary, marginBottom: Spacing.lg },
  textRight:     { textAlign: 'right' },
  sectionHeader: { fontSize: Typography.xs, fontFamily: Typography.fontSemiBold, color: Colors.textMuted, letterSpacing: 0.8, marginBottom: Spacing.xs, marginTop: Spacing.md, paddingHorizontal: 4 },
  card:          { backgroundColor: Colors.bgCard, borderRadius: Radius.lg, borderWidth: 1, borderColor: Colors.border, overflow: 'hidden', marginBottom: Spacing.xs },
  row:           { flexDirection: 'row', alignItems: 'center', padding: Spacing.md, gap: Spacing.sm },
  rowReverse:    { flexDirection: 'row-reverse' },
  rowIcon:       { width: 34, height: 34, borderRadius: Radius.sm, backgroundColor: Colors.bgElevated, alignItems: 'center', justifyContent: 'center' },
  rowIconDanger: { backgroundColor: Colors.error + '15' },
  rowContent:    { flex: 1 },
  rowLabel:      { fontSize: Typography.base, fontFamily: Typography.fontMedium, color: Colors.textPrimary },
  rowLabelDanger:{ color: Colors.error },
  rowValue:      { fontSize: Typography.xs, color: Colors.textMuted, marginTop: 1, fontFamily: Typography.fontRegular },
  divider:       { height: 1, backgroundColor: Colors.border, marginHorizontal: Spacing.md },
  badge:         { backgroundColor: Colors.primary + '22', borderRadius: Radius.full, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText:     { fontSize: Typography.xs, color: Colors.primary, fontFamily: Typography.fontSemiBold },
  footer:        { textAlign: 'center', fontSize: Typography.xs, color: Colors.textMuted, marginTop: Spacing.xl, fontFamily: Typography.fontRegular },
});
