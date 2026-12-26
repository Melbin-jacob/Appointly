import { minToTimeInput, parseMin } from '@appointly/shared';
import { useState } from 'react';
import { type Control, Controller, type FieldPath, type FieldValues } from 'react-hook-form';
import { Pressable, Switch, Text, View } from 'react-native';

import { Field } from '@/components/ui';
import { useTheme } from '@/theme';

/** A text field bound to a form field (strings only). */
export function TextInputField<F extends FieldValues>({
  control,
  name,
  label,
  error,
  ...extra
}: { control: Control<F>; name: FieldPath<F>; label: string; error?: string | undefined } & Partial<
  Parameters<typeof Field>[0]
>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Field
          label={label}
          value={field.value ?? ''}
          onChangeText={field.onChange}
          onBlur={field.onBlur}
          error={error}
          {...extra}
        />
      )}
    />
  );
}

/** Minutes from midnight typed as "09:00" or "9:00 AM"; unreadable text becomes NaN so the schema reports it. */
export function TimeField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (min: number) => void;
}) {
  const [text, setText] = useState(() => (Number.isNaN(value) ? '' : minToTimeInput(value)));
  return (
    <View style={{ flex: 1 }}>
      <Field
        label={label}
        value={text}
        placeholder="09:00"
        autoCapitalize="characters"
        autoCorrect={false}
        onChangeText={(v) => {
          setText(v);
          onChange(parseMin(v) ?? Number.NaN);
        }}
      />
    </View>
  );
}

export function SwitchRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      onPress={() => {
        onChange(!value);
      }}
      style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 }}
    >
      <Switch value={value} onValueChange={onChange} importantForAccessibility="no" />
      <Text style={{ color: theme.colors.ink, flex: 1 }}>{label}</Text>
    </Pressable>
  );
}
