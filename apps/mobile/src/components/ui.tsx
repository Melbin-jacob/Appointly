import { type ComponentRef, type ReactNode, type Ref } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';

/** Scrollable, keyboard-safe screen with ≥16px gutters. */
export function Screen({ title, children }: { title: string; children: ReactNode }) {
  const t = useTheme();
  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: t.colors.paper }]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.content, { padding: t.spacing.gutter }]}
          keyboardShouldPersistTaps="handled"
        >
          <Text accessibilityRole="header" style={[styles.title, { color: t.colors.ink }]}>
            {title}
          </Text>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

interface FieldProps extends TextInputProps {
  label: string;
  error?: string | undefined;
  hint?: string | undefined;
  ref?: Ref<ComponentRef<typeof TextInput>> | undefined;
}

export function Field({ label, error, hint, style, ref, ...props }: FieldProps) {
  const t = useTheme();
  return (
    <View style={styles.field}>
      <Text style={{ color: t.colors['ink-2'], fontWeight: '600' }}>{label}</Text>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        accessibilityHint={error ?? hint}
        placeholderTextColor={t.colors['ink-3']}
        style={[
          styles.input,
          {
            borderColor: error ? t.colors.rose : t.colors.border,
            backgroundColor: t.colors.card,
            color: t.colors.ink,
            borderRadius: t.radius.control,
          },
          style,
        ]}
        {...props}
      />
      {error ? (
        <Text accessibilityLiveRegion="polite" style={{ color: t.colors.rose }}>
          {error}
        </Text>
      ) : hint ? (
        <Text style={{ color: t.colors['ink-3'] }}>{hint}</Text>
      ) : null}
    </View>
  );
}

export function Button({
  label,
  onPress,
  busy = false,
  variant = 'primary',
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  variant?: 'primary' | 'ghost';
  /** Spoken instead of `label` when the visible text is short (e.g. "✓ Accept" → "Accept Ana · 3 pm"). */
  accessibilityLabel?: string | undefined;
}) {
  const t = useTheme();
  const primary = variant === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: busy, busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          borderRadius: t.radius.control,
          backgroundColor: primary ? t.colors.gold : t.colors.card,
          borderColor: t.colors.border,
          borderWidth: primary ? 0 : 1,
          opacity: pressed || busy ? 0.7 : 1,
        },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={primary ? t.colors['on-gold'] : t.colors.ink} />
      ) : (
        <Text style={{ color: primary ? t.colors['on-gold'] : t.colors.ink, fontWeight: '700' }}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function Notice({ tone, children }: { tone: 'error' | 'info' | 'success'; children: string }) {
  const t = useTheme();
  const bg =
    tone === 'error' ? t.colors['rose-bg'] : tone === 'success' ? t.colors['teal-bg'] : t.colors['gold-lt'];
  const fg = tone === 'error' ? t.colors.rose : tone === 'success' ? t.colors.teal : t.colors['ink-2'];
  return (
    <View
      accessibilityRole={tone === 'error' ? 'alert' : 'text'}
      style={[styles.notice, { backgroundColor: bg, borderRadius: t.radius.control }]}
    >
      <Text style={{ color: fg }}>{children}</Text>
    </View>
  );
}

/**
 * Pick one of a few options (mobile stand-in for a select / radio group): 44 pt buttons announced as radios,
 * wrapping onto lines, or one scrolling line with `scroll`.
 */
export function Choices<T extends string>({
  label,
  options,
  value,
  onChange,
  scroll = false,
  error,
}: {
  label: string;
  options: readonly { value: T; label: string; hint?: string | undefined }[];
  value: T | '';
  onChange: (value: T) => void;
  scroll?: boolean;
  error?: string | undefined;
}) {
  const t = useTheme();
  const items = options.map((o) => {
    const on = o.value === value;
    return (
      <Pressable
        key={o.value}
        accessibilityRole="radio"
        accessibilityState={{ checked: on }}
        accessibilityLabel={o.hint ? `${o.label}, ${o.hint}` : o.label}
        onPress={() => {
          onChange(o.value);
        }}
        style={[
          styles.choice,
          {
            borderRadius: t.radius.control,
            borderColor: on ? t.colors.gold : t.colors.border,
            backgroundColor: on ? t.colors['gold-lt'] : t.colors.card,
          },
        ]}
      >
        <Text style={{ color: t.colors.ink, fontWeight: on ? '700' : '400' }}>{o.label}</Text>
        {o.hint ? <Text style={{ color: t.colors['ink-3'], fontSize: 13 }}>{o.hint}</Text> : null}
      </Pressable>
    );
  });
  return (
    <View style={styles.field} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <Text style={{ color: t.colors['ink-2'], fontWeight: '600' }}>{label}</Text>
      {scroll ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.choices}>{items}</View>
        </ScrollView>
      ) : (
        <View style={[styles.choices, styles.wrap]}>{items}</View>
      )}
      {error ? (
        <Text accessibilityLiveRegion="polite" style={{ color: t.colors.rose }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export function Body({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <Text style={{ color: t.colors['ink-2'], fontSize: 16, lineHeight: 24 }}>{children}</Text>;
}

const styles = StyleSheet.create({
  choice: {
    minHeight: 44,
    justifyContent: 'center',
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  choices: { flexDirection: 'row', gap: 8 },
  wrap: { flexWrap: 'wrap' },
  flex: { flex: 1 },
  content: { gap: 16, flexGrow: 1 },
  title: { fontSize: 28, fontWeight: '700', marginBottom: 8 },
  field: { gap: 6 },
  input: { minHeight: 48, borderWidth: 1, paddingHorizontal: 12, fontSize: 16 },
  button: { minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  notice: { paddingHorizontal: 12, paddingVertical: 10 },
});
