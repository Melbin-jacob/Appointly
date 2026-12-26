import { minToTimeInput, parseMin, type StaffDayHours } from '@appointly/shared';
import { format } from '@appointly/shared/copy';
import { useState } from 'react';
import {
  type Control,
  Controller,
  type FieldPath,
  type FieldValues,
  useFormContext,
  useWatch,
} from 'react-hook-form';
import { Pressable, Switch, Text, View } from 'react-native';

import { Body, Field } from '@/components/ui';
import { useCopy } from '@/providers/locale';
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

/** Any form with a `weekdays` array of staff day hours (staff Hours tab, join screen). */
interface WeekdaysShape {
  weekdays: StaffDayHours[];
}

/**
 * Per-day working switch + typed start/end (0 = Monday … 6 = Sunday), web `WeekdayHoursFields`. Render inside a
 * react-hook-form `FormProvider` whose values include `weekdays` sorted Monday first.
 */
export function WeekdayHoursFields() {
  const t = useCopy();
  const theme = useTheme();
  const { control, formState } = useFormContext<WeekdaysShape>();
  const days = useWatch({ control, name: 'weekdays' });
  return (
    <>
      {days.map((d, i) => {
        const dayName = t.weekdayNames[d.weekday] ?? '';
        const err = formState.errors.weekdays?.[i];
        const msg = err?.message ?? err?.endMin?.message ?? err?.startMin?.message;
        return (
          <View
            key={d.weekday}
            style={{ gap: 4, borderTopWidth: 1, borderColor: theme.colors.border, paddingTop: 8 }}
          >
            <Controller
              control={control}
              name={`weekdays.${i}.isWorking`}
              render={({ field }) => (
                <SwitchRow
                  label={format(t.portal.hours.workOn, { day: dayName })}
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
            {d.isWorking ? (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {(['startMin', 'endMin'] as const).map((name) => (
                  <Controller
                    key={name}
                    control={control}
                    name={`weekdays.${i}.${name}`}
                    render={({ field }) => (
                      <TimeField
                        label={`${dayName} ${name === 'startMin' ? t.portal.hours.starts : t.portal.hours.ends}`}
                        value={field.value}
                        onChange={field.onChange}
                      />
                    )}
                  />
                ))}
              </View>
            ) : (
              <Body>{t.portal.hours.off}</Body>
            )}
            {msg ? (
              <Text accessibilityLiveRegion="polite" style={{ color: theme.colors.rose }}>
                {msg}
              </Text>
            ) : null}
          </View>
        );
      })}
    </>
  );
}
