// src/screens/profile/ShareLinkScreen.tsx
import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Share, Clipboard } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { useAuthStore } from '../../store/authStore';
import { useTranslation } from '../../i18n';
import { Colors, Spacing, Typography, Radius } from '../../theme';

export default function ShareLinkScreen({ navigation }: any) {
  const { business } = useAuthStore();
  const { t, isRTL } = useTranslation();
  const [copied, setCopied] = useState(false);

  const bookingUrl = `https://appointly.com/book/${business?.profile_slug}`;
  const mapsUrl = business?.google_maps_link;

  const copyLink = async () => {
    Clipboard.setString(bookingUrl);
    setCopied(true);
    Toast.show({ type: 'success', text1: 'Link copied!', text2: bookingUrl });
    setTimeout(() => setCopied(false), 2000);
  };

  const shareLink = async () => {
    await Share.share({
      message: `Book an appointment at ${business?.business_name}: ${bookingUrl}`,
      url:     bookingUrl,
      title:   `Book at ${business?.business_name}`,
    });
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity onPress={() => navigation.goBack()} style={styles.close}>
        <Ionicons name="close" size={24} color={Colors.textPrimary} />
      </TouchableOpacity>

      <View style={styles.iconWrap}>
        <Ionicons name="link" size={32} color={Colors.primary} />
      </View>
      <Text style={styles.title}>{t('dashboard.bookingLink')}</Text>
      <Text style={styles.sub}>Share this link so customers can book online</Text>

      {/* Link display */}
      <TouchableOpacity style={styles.linkBox} onPress={copyLink} activeOpacity={0.8}>
        <Text style={styles.linkText} numberOfLines={2}>{bookingUrl}</Text>
        <Ionicons name={copied ? 'checkmark-circle' : 'copy-outline'} size={20} color={copied ? Colors.success : Colors.primary} />
      </TouchableOpacity>

      {/* Action buttons */}
      <TouchableOpacity style={styles.btnPrimary} onPress={shareLink}>
        <Ionicons name="share-outline" size={18} color={Colors.ink ?? '#0A0A0F'} />
        <Text style={styles.btnPrimaryText}>Share link</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.btnOutline} onPress={copyLink}>
        <Ionicons name="copy-outline" size={18} color={Colors.primary} />
        <Text style={styles.btnOutlineText}>{copied ? '✓ Copied!' : 'Copy link'}</Text>
      </TouchableOpacity>

      {mapsUrl && (
        <View style={styles.mapsHint}>
          <Ionicons name="map-outline" size={14} color={Colors.textMuted} />
          <Text style={styles.mapsText}>
            Paste this link in your Google Maps business listing so customers can book directly.
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container:     { flex: 1, backgroundColor: Colors.bg, padding: Spacing.lg, alignItems: 'center', justifyContent: 'center' },
  close:         { position: 'absolute', top: Spacing.xl, right: Spacing.lg },
  iconWrap:      { width: 72, height: 72, borderRadius: 36, backgroundColor: Colors.primary + '20', alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.md },
  title:         { fontSize: Typography.xl, fontFamily: Typography.fontBold, color: Colors.textPrimary, marginBottom: 6 },
  sub:           { fontSize: Typography.sm, color: Colors.textSecondary, textAlign: 'center', marginBottom: Spacing.xl, lineHeight: 20 },
  linkBox:       { width: '100%', flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, backgroundColor: Colors.bgCard, borderRadius: Radius.lg, borderWidth: 1.5, borderColor: Colors.primary + '40', padding: Spacing.md, marginBottom: Spacing.md },
  linkText:      { flex: 1, fontSize: Typography.xs, color: Colors.primary, fontFamily: Typography.fontMedium },
  btnPrimary:    { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, backgroundColor: Colors.primary, borderRadius: Radius.md, height: 52, marginBottom: Spacing.sm },
  btnPrimaryText:{ fontSize: Typography.base, fontFamily: Typography.fontSemiBold, color: Colors.white },
  btnOutline:    { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, borderWidth: 1.5, borderColor: Colors.primary, borderRadius: Radius.md, height: 52 },
  btnOutlineText:{ fontSize: Typography.base, fontFamily: Typography.fontMedium, color: Colors.primary },
  mapsHint:      { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.xs, marginTop: Spacing.lg, padding: Spacing.sm, backgroundColor: Colors.bgElevated, borderRadius: Radius.md },
  mapsText:      { flex: 1, fontSize: Typography.xs, color: Colors.textMuted, lineHeight: 16 },
});
