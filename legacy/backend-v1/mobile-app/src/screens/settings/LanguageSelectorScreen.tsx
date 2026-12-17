// src/screens/settings/LanguageSelectorScreen.tsx
import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  TextInput, Animated, Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { useTranslation, LANGUAGES, Language } from '../../i18n';
import { Colors, Spacing, Typography, Radius, Shadows } from '../../theme';

export default function LanguageSelectorScreen({ navigation }: any) {
  const { t, language: current, setLanguage, isRTL } = useTranslation();
  const [search, setSearch] = useState('');
  const [applying, setApplying] = useState<string | null>(null);

  const filtered = LANGUAGES.filter((l) =>
    l.name.toLowerCase().includes(search.toLowerCase()) ||
    l.nameEn.toLowerCase().includes(search.toLowerCase())
  );

  const handleSelect = useCallback(async (lang: Language) => {
    if (lang.code === current.code) return;
    setApplying(lang.code);
    try {
      await setLanguage(lang.code);
      Toast.show({
        type:  'success',
        text1: t('settings.languageChanged'),
        text2: t('settings.languageChangedHint'),
      });
      navigation.goBack();
    } catch {
      Toast.show({ type: 'error', text1: 'Failed to change language' });
    } finally {
      setApplying(null);
    }
  }, [current.code, setLanguage, t]);

  return (
    <View style={styles.container}>

      {/* Header */}
      <View style={[styles.header, isRTL && styles.rowReverse]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons
            name={isRTL ? 'arrow-forward' : 'arrow-back'}
            size={22} color={Colors.textPrimary}
          />
        </TouchableOpacity>
        <Text style={styles.title}>{t('settings.selectLanguage')}</Text>
        <View style={{ width: 36 }} />
      </View>

      {/* Current language banner */}
      <View style={styles.currentBanner}>
        <View style={styles.currentLeft}>
          <Text style={styles.currentFlag}>{current.flag}</Text>
          <View>
            <Text style={styles.currentLabel}>{t('settings.language')}</Text>
            <Text style={styles.currentName}>{current.name}</Text>
          </View>
        </View>
        <View style={styles.activeDot}>
          <Ionicons name="checkmark" size={12} color={Colors.white} />
        </View>
      </View>

      {/* Search */}
      <View style={styles.searchContainer}>
        <Ionicons name="search-outline" size={16} color={Colors.textMuted} style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search language..."
          placeholderTextColor={Colors.textMuted}
          value={search}
          onChangeText={setSearch}
          selectionColor={Colors.primary}
          textAlign={isRTL ? 'right' : 'left'}
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch('')}>
            <Ionicons name="close-circle" size={16} color={Colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      {/* Language List */}
      <FlatList
        data={filtered}
        keyExtractor={(l) => l.code}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        renderItem={({ item: lang }) => {
          const isActive   = lang.code === current.code;
          const isLoading  = applying === lang.code;

          return (
            <TouchableOpacity
              style={[styles.langCard, isActive && styles.langCardActive]}
              onPress={() => handleSelect(lang)}
              activeOpacity={0.75}
            >
              {/* Flag */}
              <View style={[styles.flagContainer, isActive && styles.flagContainerActive]}>
                <Text style={styles.flag}>{lang.flag}</Text>
              </View>

              {/* Names */}
              <View style={styles.langInfo}>
                <Text style={[styles.langName, isActive && styles.langNameActive]}>
                  {lang.name}
                </Text>
                <Text style={styles.langNameEn}>{lang.nameEn}</Text>
                {lang.rtl && (
                  <View style={styles.rtlBadge}>
                    <Text style={styles.rtlText}>RTL</Text>
                  </View>
                )}
              </View>

              {/* Right side */}
              <View style={styles.langRight}>
                {isLoading ? (
                  <View style={styles.loadingRing} />
                ) : isActive ? (
                  <View style={styles.checkCircle}>
                    <Ionicons name="checkmark" size={14} color={Colors.white} />
                  </View>
                ) : (
                  <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
                )}
              </View>
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={() => (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No languages found</Text>
          </View>
        )}
      />

      {/* RTL note */}
      <View style={styles.rtlNote}>
        <Ionicons name="information-circle-outline" size={14} color={Colors.textMuted} />
        <Text style={styles.rtlNoteText}>
          Selecting Arabic will enable right-to-left layout. App may restart to apply.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container:          { flex: 1, backgroundColor: Colors.bg },
  header:             { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: Spacing.lg, paddingTop: Spacing.xl },
  rowReverse:         { flexDirection: 'row-reverse' },
  backBtn:            { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  title:              { fontSize: Typography.lg, fontFamily: Typography.fontBold, color: Colors.textPrimary },
  currentBanner:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: Spacing.lg, marginBottom: Spacing.md, backgroundColor: Colors.primary + '15', borderRadius: Radius.lg, padding: Spacing.md, borderWidth: 1, borderColor: Colors.primary + '30' },
  currentLeft:        { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  currentFlag:        { fontSize: 28 },
  currentLabel:       { fontSize: Typography.xs, color: Colors.primary, fontFamily: Typography.fontMedium, textTransform: 'uppercase', letterSpacing: 0.5 },
  currentName:        { fontSize: Typography.base, color: Colors.textPrimary, fontFamily: Typography.fontSemiBold },
  activeDot:          { width: 22, height: 22, borderRadius: 11, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  searchContainer:    { flexDirection: 'row', alignItems: 'center', marginHorizontal: Spacing.lg, marginBottom: Spacing.md, backgroundColor: Colors.bgInput, borderRadius: Radius.lg, borderWidth: 1.5, borderColor: Colors.border, paddingHorizontal: Spacing.md, height: 44 },
  searchIcon:         { marginRight: Spacing.sm },
  searchInput:        { flex: 1, color: Colors.textPrimary, fontSize: Typography.sm, fontFamily: Typography.fontRegular },
  list:               { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xxl },
  langCard:           { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.bgCard, borderRadius: Radius.lg, padding: Spacing.md, marginBottom: Spacing.sm, borderWidth: 1.5, borderColor: Colors.border, gap: Spacing.sm, ...Shadows.card },
  langCardActive:     { borderColor: Colors.primary, backgroundColor: Colors.primary + '08' },
  flagContainer:      { width: 46, height: 46, borderRadius: Radius.md, backgroundColor: Colors.bgElevated, alignItems: 'center', justifyContent: 'center' },
  flagContainerActive:{ backgroundColor: Colors.primary + '15' },
  flag:               { fontSize: 24 },
  langInfo:           { flex: 1, gap: 2 },
  langName:           { fontSize: Typography.base, fontFamily: Typography.fontSemiBold, color: Colors.textPrimary },
  langNameActive:     { color: Colors.primary },
  langNameEn:         { fontSize: Typography.xs, color: Colors.textMuted, fontFamily: Typography.fontRegular },
  rtlBadge:           { alignSelf: 'flex-start', backgroundColor: Colors.warning + '22', borderRadius: Radius.sm, paddingHorizontal: 6, paddingVertical: 2, marginTop: 2 },
  rtlText:            { fontSize: 10, color: Colors.warning, fontFamily: Typography.fontSemiBold },
  langRight:          { width: 24, alignItems: 'center' },
  checkCircle:        { width: 22, height: 22, borderRadius: 11, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  loadingRing:        { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: Colors.primary, borderTopColor: 'transparent' },
  empty:              { alignItems: 'center', paddingTop: Spacing.xl },
  emptyText:          { color: Colors.textMuted, fontFamily: Typography.fontMedium },
  rtlNote:            { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.xs, margin: Spacing.lg, marginTop: 0, padding: Spacing.sm, backgroundColor: Colors.bgElevated, borderRadius: Radius.md },
  rtlNoteText:        { flex: 1, fontSize: Typography.xs, color: Colors.textMuted, fontFamily: Typography.fontRegular, lineHeight: 16 },
});
