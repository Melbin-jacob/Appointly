// src/components/common/index.tsx
import React from 'react';
import {
  TouchableOpacity, Text, View, TextInput,
  ActivityIndicator, StyleSheet, ViewStyle, TextStyle,
} from 'react-native';
import { Colors, Spacing, Radius, Typography, Shadows } from '../../theme';

// ── PrimaryButton ─────────────────────────────────────────────
interface ButtonProps {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  style?: ViewStyle;
  fullWidth?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  title, onPress, loading, disabled, variant = 'primary', style, fullWidth = true,
}) => {
  const bgMap = {
    primary:   Colors.primary,
    secondary: Colors.bgElevated,
    danger:    Colors.error,
    ghost:     'transparent',
  };
  const textMap = {
    primary:   Colors.white,
    secondary: Colors.textPrimary,
    danger:    Colors.white,
    ghost:     Colors.primary,
  };

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.8}
      style={[
        styles.button,
        { backgroundColor: bgMap[variant], width: fullWidth ? '100%' : undefined },
        variant === 'ghost' && { borderWidth: 1.5, borderColor: Colors.primary },
        disabled && { opacity: 0.5 },
        style,
      ]}
    >
      {loading
        ? <ActivityIndicator color={textMap[variant]} size="small" />
        : <Text style={[styles.buttonText, { color: textMap[variant] }]}>{title}</Text>
      }
    </TouchableOpacity>
  );
};

// ── Input ─────────────────────────────────────────────────────
interface InputProps {
  label?: string;
  placeholder?: string;
  value: string;
  onChangeText: (v: string) => void;
  secureTextEntry?: boolean;
  keyboardType?: any;
  autoCapitalize?: any;
  error?: string;
  multiline?: boolean;
  numberOfLines?: number;
  style?: ViewStyle;
  icon?: React.ReactNode;
}

export const Input: React.FC<InputProps> = ({
  label, placeholder, value, onChangeText, secureTextEntry,
  keyboardType, autoCapitalize, error, multiline, numberOfLines, style, icon,
}) => (
  <View style={[styles.inputWrapper, style]}>
    {label && <Text style={styles.label}>{label}</Text>}
    <View style={[styles.inputContainer, error && styles.inputError]}>
      {icon && <View style={styles.inputIcon}>{icon}</View>}
      <TextInput
        style={[styles.input, icon && { paddingLeft: 0 }, multiline && { height: 80, textAlignVertical: 'top' }]}
        placeholder={placeholder}
        placeholderTextColor={Colors.textMuted}
        value={value}
        onChangeText={onChangeText}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType || 'default'}
        autoCapitalize={autoCapitalize || 'none'}
        multiline={multiline}
        numberOfLines={numberOfLines}
        selectionColor={Colors.primary}
      />
    </View>
    {error && <Text style={styles.errorText}>{error}</Text>}
  </View>
);

// ── Card ──────────────────────────────────────────────────────
interface CardProps {
  children: React.ReactNode;
  style?: ViewStyle;
  onPress?: () => void;
  glow?: boolean;
}

export const Card: React.FC<CardProps> = ({ children, style, onPress, glow }) => {
  const cardStyle = [styles.card, glow && Shadows.glow, style];
  if (onPress) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.85} style={cardStyle}>
        {children}
      </TouchableOpacity>
    );
  }
  return <View style={cardStyle}>{children}</View>;
};

// ── Badge ─────────────────────────────────────────────────────
interface BadgeProps {
  label: string;
  color?: string;
  textColor?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  label,
  color = Colors.primary,
  textColor = Colors.white,
}) => (
  <View style={[styles.badge, { backgroundColor: color + '22', borderColor: color }]}>
    <Text style={[styles.badgeText, { color }]}>{label}</Text>
  </View>
);

// ── StarRating ────────────────────────────────────────────────
export const StarRating: React.FC<{ rating: number; size?: number }> = ({ rating, size = 14 }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
    {[1, 2, 3, 4, 5].map((i) => (
      <Text key={i} style={{ fontSize: size, color: i <= rating ? Colors.starGold : Colors.textMuted }}>
        ★
      </Text>
    ))}
  </View>
);

// ── Divider ───────────────────────────────────────────────────
export const Divider = () => <View style={styles.divider} />;

// ── Styles ────────────────────────────────────────────────────
const styles = StyleSheet.create({
  button: {
    height: 52, borderRadius: Radius.md, alignItems: 'center',
    justifyContent: 'center', ...Shadows.card,
  },
  buttonText: {
    fontSize: Typography.base, fontFamily: Typography.fontSemiBold, letterSpacing: 0.3,
  },
  inputWrapper: { marginBottom: Spacing.md },
  label: {
    fontSize: Typography.sm, color: Colors.textSecondary,
    fontFamily: Typography.fontMedium, marginBottom: Spacing.xs,
  },
  inputContainer: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: Colors.bgInput, borderRadius: Radius.md,
    borderWidth: 1.5, borderColor: Colors.border, paddingHorizontal: Spacing.md,
  },
  inputError:  { borderColor: Colors.error },
  inputIcon:   { marginRight: Spacing.sm },
  input: {
    flex: 1, height: 50, color: Colors.textPrimary,
    fontSize: Typography.base, fontFamily: Typography.fontRegular,
  },
  errorText: {
    fontSize: Typography.xs, color: Colors.error,
    marginTop: 4, fontFamily: Typography.fontRegular,
  },
  card: {
    backgroundColor: Colors.bgCard, borderRadius: Radius.lg,
    padding: Spacing.md, borderWidth: 1, borderColor: Colors.border,
    ...Shadows.card,
  },
  badge: {
    paddingHorizontal: Spacing.sm, paddingVertical: 3,
    borderRadius: Radius.full, borderWidth: 1,
  },
  badgeText: { fontSize: Typography.xs, fontFamily: Typography.fontSemiBold },
  divider: { height: 1, backgroundColor: Colors.border, marginVertical: Spacing.md },
});
