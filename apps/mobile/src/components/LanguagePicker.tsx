import { AVAILABLE_LOCALES, LOCALE_NAMES } from '@appointly/shared';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Notice } from '@/components/ui';
import { useCopy, useLocaleChoice } from '@/providers/locale';
import { useTheme } from '@/theme';

/**
 * Language menu (D-19, web parity): each offered language in its own name. Choosing one applies at once and is
 * saved on the device and the account. Hidden while only one language exists.
 */
export function LanguagePicker() {
  const t = useCopy();
  const theme = useTheme();
  const { locale, choose, restartForDirection } = useLocaleChoice();
  const [open, setOpen] = useState(false);
  if (AVAILABLE_LOCALES.length < 2) return null;
  return (
    <View style={styles.gap}>
      <Button
        variant="ghost"
        label={`${t.shell.language}: ${LOCALE_NAMES[locale]}`}
        onPress={() => {
          setOpen(true);
        }}
      />
      {restartForDirection ? <Notice tone="info">{t.shell.languageRestart}</Notice> : null}
      <Modal
        visible={open}
        animationType="slide"
        onRequestClose={() => {
          setOpen(false);
        }}
      >
        <SafeAreaView
          style={[styles.sheet, { backgroundColor: theme.colors.paper, padding: theme.spacing.gutter }]}
        >
          <Text accessibilityRole="header" style={[styles.title, { color: theme.colors.ink }]}>
            {t.shell.language}
          </Text>
          <View accessibilityRole="radiogroup" style={styles.gap}>
            {AVAILABLE_LOCALES.map((l) => {
              const selected = l === locale;
              return (
                <Pressable
                  key={l}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={LOCALE_NAMES[l]}
                  onPress={() => {
                    setOpen(false);
                    if (!selected) void choose(l);
                  }}
                  style={({ pressed }) => [
                    styles.option,
                    {
                      borderRadius: theme.radius.control,
                      borderColor: selected ? theme.colors.gold : theme.colors.border,
                      backgroundColor: selected ? theme.colors['gold-lt'] : theme.colors.card,
                      opacity: pressed ? 0.7 : 1,
                    },
                  ]}
                >
                  <Text
                    style={{ color: theme.colors.ink, fontSize: 16, fontWeight: selected ? '700' : '400' }}
                  >
                    {LOCALE_NAMES[l]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Button
            variant="ghost"
            label={t.common.close}
            onPress={() => {
              setOpen(false);
            }}
          />
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 8 },
  sheet: { flex: 1, gap: 16 },
  title: { fontSize: 24, fontWeight: '700' },
  option: { minHeight: 48, borderWidth: 1, justifyContent: 'center', paddingHorizontal: 16 },
});
