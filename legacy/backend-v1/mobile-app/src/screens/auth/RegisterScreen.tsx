// src/screens/auth/RegisterScreen.tsx
import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  KeyboardAvoidingView, Platform, TouchableOpacity,
} from 'react-native';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Toast from 'react-native-toast-message';
import { Ionicons } from '@expo/vector-icons';
import { authAPI } from '../../services/api';
import { Button, Input, Divider } from '../../components/common';
import { Colors, Spacing, Typography, Radius } from '../../theme';

const schema = z.object({
  business_name: z.string().min(2, 'Business name is required'),
  username:      z.string().min(3).max(30).regex(/^[a-zA-Z0-9_]+$/, 'Only letters, numbers, underscore'),
  address:       z.string().min(5, 'Address is required'),
  phone:         z.string().optional(),
  email:         z.string().email('Invalid email'),
  password:      z.string().min(8).regex(/^(?=.*[A-Z])(?=.*\d)/, 'Must include uppercase + number'),
  confirmPass:   z.string(),
}).refine((d) => d.password === d.confirmPass, {
  message: 'Passwords do not match',
  path:    ['confirmPass'],
});
type FormData = z.infer<typeof schema>;

export default function RegisterScreen({ navigation }: any) {
  const [loading, setLoading] = useState(false);

  const { control, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (data: FormData) => {
    setLoading(true);
    try {
      await authAPI.register(data);
      Toast.show({
        type: 'success',
        text1: '🎉 Account created!',
        text2: 'Your 30-day free trial has started.',
      });
      navigation.navigate('Login');
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: 'Registration failed',
        text2: err?.response?.data?.error || 'Please try again',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back}>
          <Ionicons name="arrow-back" size={22} color={Colors.textPrimary} />
        </TouchableOpacity>

        <Text style={styles.title}>Create your business</Text>
        <Text style={styles.subtitle}>Set up your Appointly profile in minutes</Text>

        {/* Step 1 - Business Info */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>📍 Business Details</Text>

          <Controller control={control} name="business_name"
            render={({ field: { onChange, value } }) => (
              <Input label="Business name" placeholder="e.g. Mike's Barbershop"
                value={value || ''} onChangeText={onChange}
                autoCapitalize="words" error={errors.business_name?.message}
                icon={<Ionicons name="business-outline" size={18} color={Colors.textMuted} />}
              />
            )}
          />

          <Controller control={control} name="address"
            render={({ field: { onChange, value } }) => (
              <Input label="Business address" placeholder="123 Main St, City, State"
                value={value || ''} onChangeText={onChange}
                autoCapitalize="words" error={errors.address?.message}
                icon={<Ionicons name="location-outline" size={18} color={Colors.textMuted} />}
              />
            )}
          />

          <Controller control={control} name="phone"
            render={({ field: { onChange, value } }) => (
              <Input label="Phone (optional)" placeholder="+1 555 000 0000"
                value={value || ''} onChangeText={onChange}
                keyboardType="phone-pad" error={errors.phone?.message}
                icon={<Ionicons name="call-outline" size={18} color={Colors.textMuted} />}
              />
            )}
          />
        </View>

        <Divider />

        {/* Step 2 - Account */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>🔐 Account Setup</Text>

          <Controller control={control} name="username"
            render={({ field: { onChange, value } }) => (
              <Input label="Username" placeholder="mikebarbershop"
                value={value || ''} onChangeText={onChange}
                error={errors.username?.message}
                icon={<Ionicons name="at-outline" size={18} color={Colors.textMuted} />}
              />
            )}
          />

          <Controller control={control} name="email"
            render={({ field: { onChange, value } }) => (
              <Input label="Email address" placeholder="you@yourbusiness.com"
                value={value || ''} onChangeText={onChange}
                keyboardType="email-address" error={errors.email?.message}
                icon={<Ionicons name="mail-outline" size={18} color={Colors.textMuted} />}
              />
            )}
          />

          <Controller control={control} name="password"
            render={({ field: { onChange, value } }) => (
              <Input label="Password" placeholder="Min 8 chars, 1 uppercase, 1 number"
                value={value || ''} onChangeText={onChange}
                secureTextEntry error={errors.password?.message}
                icon={<Ionicons name="lock-closed-outline" size={18} color={Colors.textMuted} />}
              />
            )}
          />

          <Controller control={control} name="confirmPass"
            render={({ field: { onChange, value } }) => (
              <Input label="Confirm password" placeholder="Repeat your password"
                value={value || ''} onChangeText={onChange}
                secureTextEntry error={errors.confirmPass?.message}
                icon={<Ionicons name="shield-checkmark-outline" size={18} color={Colors.textMuted} />}
              />
            )}
          />
        </View>

        <Text style={styles.terms}>
          By creating an account you agree to Appointly's Terms of Service and Privacy Policy.
          First 30 days free, then $1/day.
        </Text>

        <Button title="Create Business Account" onPress={handleSubmit(onSubmit)} loading={loading} />

        <View style={styles.footer}>
          <Text style={styles.footerText}>Already have an account? </Text>
          <TouchableOpacity onPress={() => navigation.navigate('Login')}>
            <Text style={styles.footerLink}>Sign in</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: Colors.bg },
  scroll:       { flexGrow: 1, padding: Spacing.lg },
  back:         { marginBottom: Spacing.lg },
  title:        { fontSize: Typography.xxl, fontFamily: Typography.fontBold, color: Colors.textPrimary },
  subtitle:     { fontSize: Typography.sm, color: Colors.textSecondary, marginBottom: Spacing.xl, marginTop: 4 },
  section:      { marginBottom: Spacing.sm },
  sectionLabel: { fontSize: Typography.sm, fontFamily: Typography.fontSemiBold, color: Colors.textSecondary, marginBottom: Spacing.md },
  terms:        { fontSize: Typography.xs, color: Colors.textMuted, textAlign: 'center', marginBottom: Spacing.md, lineHeight: 18 },
  footer:       { flexDirection: 'row', justifyContent: 'center', marginTop: Spacing.lg, paddingBottom: Spacing.xxl },
  footerText:   { color: Colors.textSecondary, fontSize: Typography.sm },
  footerLink:   { color: Colors.primary, fontSize: Typography.sm, fontFamily: Typography.fontSemiBold },
});
