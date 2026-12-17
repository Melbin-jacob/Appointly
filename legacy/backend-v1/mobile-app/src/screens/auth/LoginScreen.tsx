// src/screens/auth/LoginScreen.tsx
import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  KeyboardAvoidingView, Platform, TouchableOpacity, Image,
} from 'react-native';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Toast from 'react-native-toast-message';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../../store/authStore';
import { Button, Input } from '../../components/common';
import { Colors, Spacing, Typography, Radius } from '../../theme';

const schema = z.object({
  email:    z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});
type FormData = z.infer<typeof schema>;

export default function LoginScreen({ navigation }: any) {
  const [showPass, setShowPass] = useState(false);
  const { login } = useAuthStore();

  const { control, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (data: FormData) => {
    try {
      await login(data.email, data.password);
      // Navigation handled by root layout after auth state change
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: 'Login failed',
        text2: err?.response?.data?.error || 'Please check your credentials',
      });
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Logo / Brand */}
        <View style={styles.header}>
          <View style={styles.logoCircle}>
            <Ionicons name="calendar-sharp" size={36} color={Colors.primary} />
          </View>
          <Text style={styles.brand}>Appointly</Text>
          <Text style={styles.tagline}>Manage your bookings beautifully</Text>
        </View>

        {/* Form Card */}
        <View style={styles.card}>
          <Text style={styles.title}>Welcome back</Text>
          <Text style={styles.subtitle}>Sign in to your business account</Text>

          <Controller
            control={control} name="email"
            render={({ field: { onChange, value } }) => (
              <Input
                label="Email address"
                placeholder="you@yourbusiness.com"
                value={value || ''}
                onChangeText={onChange}
                keyboardType="email-address"
                error={errors.email?.message}
                icon={<Ionicons name="mail-outline" size={18} color={Colors.textMuted} />}
              />
            )}
          />

          <Controller
            control={control} name="password"
            render={({ field: { onChange, value } }) => (
              <Input
                label="Password"
                placeholder="Enter your password"
                value={value || ''}
                onChangeText={onChange}
                secureTextEntry={!showPass}
                error={errors.password?.message}
                icon={<Ionicons name="lock-closed-outline" size={18} color={Colors.textMuted} />}
              />
            )}
          />

          <TouchableOpacity
            onPress={() => navigation.navigate('ForgotPassword')}
            style={styles.forgotBtn}
          >
            <Text style={styles.forgotText}>Forgot password?</Text>
          </TouchableOpacity>

          <Button
            title="Sign In"
            onPress={handleSubmit(onSubmit)}
            loading={isSubmitting}
          />
        </View>

        {/* Register link */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>New to Appointly? </Text>
          <TouchableOpacity onPress={() => navigation.navigate('Register')}>
            <Text style={styles.footerLink}>Create your business profile</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.trial}>✨ 30-day free trial — no credit card needed</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bg },
  scroll: { flexGrow: 1, padding: Spacing.lg, justifyContent: 'center' },
  header: { alignItems: 'center', marginBottom: Spacing.xl },
  logoCircle: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: Colors.primary + '22',
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: Colors.primary + '44',
    marginBottom: Spacing.md,
  },
  brand: {
    fontSize: Typography.xxl, fontFamily: Typography.fontBold,
    color: Colors.textPrimary, letterSpacing: -0.5,
  },
  tagline: { fontSize: Typography.sm, color: Colors.textSecondary, marginTop: 4 },
  card: {
    backgroundColor: Colors.bgCard, borderRadius: Radius.xl,
    padding: Spacing.lg, borderWidth: 1, borderColor: Colors.border,
  },
  title: {
    fontSize: Typography.xl, fontFamily: Typography.fontBold,
    color: Colors.textPrimary, marginBottom: 4,
  },
  subtitle: {
    fontSize: Typography.sm, color: Colors.textSecondary,
    marginBottom: Spacing.lg, fontFamily: Typography.fontRegular,
  },
  forgotBtn: { alignSelf: 'flex-end', marginBottom: Spacing.md, marginTop: -Spacing.xs },
  forgotText: { fontSize: Typography.sm, color: Colors.primary, fontFamily: Typography.fontMedium },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: Spacing.lg },
  footerText: { color: Colors.textSecondary, fontSize: Typography.sm },
  footerLink: { color: Colors.primary, fontSize: Typography.sm, fontFamily: Typography.fontSemiBold },
  trial: { textAlign: 'center', color: Colors.textMuted, fontSize: Typography.xs, marginTop: Spacing.md },
});
