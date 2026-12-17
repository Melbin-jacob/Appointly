// src/screens/billing/BillingScreen.tsx
import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
} from 'react-native';
import { useStripe } from '@stripe/stripe-react-native';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { format } from 'date-fns';
import Toast from 'react-native-toast-message';
import { billingAPI } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { Button, Card, Badge } from '../../components/common';
import { Colors, Spacing, Typography, Radius } from '../../theme';

const planStatusColors: Record<string, string> = {
  trialing: Colors.info,
  active:   Colors.success,
  past_due: Colors.warning,
  canceled: Colors.error,
  restricted: Colors.error,
};

export default function BillingScreen({ navigation }: any) {
  const { business, refreshBusiness } = useAuthStore();
  const { initPaymentSheet, presentPaymentSheet } = useStripe();
  const [loadingCard, setLoadingCard] = useState(false);

  const { data: billingData, refetch } = useQuery({
    queryKey: ['billing'],
    queryFn:  () => billingAPI.getStatus(),
  });
  const billing = billingData?.data;

  const subscribeMutation = useMutation({
    mutationFn: (pmId: string) => billingAPI.subscribe(pmId),
    onSuccess:  () => {
      refetch();
      refreshBusiness();
      Toast.show({ type: 'success', text1: '🎉 Subscription active!', text2: 'Your bookings are live.' });
    },
    onError: () => Toast.show({ type: 'error', text1: 'Subscription failed. Try again.' }),
  });

  const handleAddCard = async () => {
    setLoadingCard(true);
    try {
      // Get setup intent client secret from backend
      const { data } = await billingAPI.createSetupIntent();
      const { clientSecret } = data;

      // Init Stripe payment sheet
      const { error: initError } = await initPaymentSheet({
        setupIntentClientSecret: clientSecret,
        merchantDisplayName:     'Appointly',
        style:                   'alwaysDark',
      });
      if (initError) throw new Error(initError.message);

      // Present Stripe UI
      const { error: presentError, paymentOption } = await presentPaymentSheet();
      if (presentError) throw new Error(presentError.message);

      // Subscribe
      if (paymentOption?.value) {
        await subscribeMutation.mutateAsync(paymentOption.value);
      }
    } catch (err: any) {
      if (!err.message?.includes('canceled')) {
        Toast.show({ type: 'error', text1: err.message || 'Payment setup failed' });
      }
    } finally {
      setLoadingCard(false);
    }
  };

  const cancelMutation = useMutation({
    mutationFn: () => billingAPI.cancel(),
    onSuccess:  () => {
      refetch();
      Toast.show({ type: 'info', text1: 'Subscription cancelled' });
    },
  });

  const trialDaysLeft = business?.subscription_status === 'trialing'
    ? Math.max(0, Math.ceil((new Date(business.trial_ends_at!).getTime() - Date.now()) / 86400000))
    : null;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <TouchableOpacity onPress={() => navigation.goBack()} style={styles.close}>
        <Ionicons name="close" size={24} color={Colors.textPrimary} />
      </TouchableOpacity>

      <Text style={styles.title}>Billing & Subscription</Text>

      {/* Current Status */}
      <Card style={styles.statusCard} glow>
        <View style={styles.statusRow}>
          <Text style={styles.planName}>Appointly Pro</Text>
          <Badge
            label={(business?.subscription_status || 'trialing').toUpperCase()}
            color={planStatusColors[business?.subscription_status || 'trialing']}
          />
        </View>
        <Text style={styles.price}>$1 <Text style={styles.priceSub}>/ day · billed monthly (~$30/mo)</Text></Text>

        {trialDaysLeft !== null && (
          <View style={styles.trialInfo}>
            <Ionicons name="hourglass-outline" size={14} color={Colors.info} />
            <Text style={styles.trialText}>
              {trialDaysLeft > 0
                ? `${trialDaysLeft} days remaining in free trial`
                : 'Free trial has ended'}
            </Text>
          </View>
        )}

        {billing?.current_period_end && (
          <Text style={styles.renewText}>
            Next billing: {format(new Date(billing.current_period_end), 'MMMM d, yyyy')}
          </Text>
        )}
      </Card>

      {/* What's included */}
      <Card style={styles.featuresCard}>
        <Text style={styles.featuresTitle}>Everything included</Text>
        {[
          'Unlimited booking slots',
          'Push notifications for new bookings',
          'Accept / decline with notes',
          'Customer email confirmations',
          'Public booking profile page',
          'Google Maps profile integration',
          'Star reviews from customers',
          'Pricing tab (optional)',
        ].map((f) => (
          <View key={f} style={styles.featureRow}>
            <Ionicons name="checkmark-circle" size={16} color={Colors.success} />
            <Text style={styles.featureText}>{f}</Text>
          </View>
        ))}
      </Card>

      {/* CTA */}
      {business?.subscription_status !== 'active' && (
        <Button
          title={loadingCard ? 'Setting up...' : '💳 Add Payment Method'}
          onPress={handleAddCard}
          loading={loadingCard}
          style={{ marginTop: Spacing.md }}
        />
      )}

      {business?.subscription_status === 'active' && (
        <Button
          title="Cancel Subscription"
          variant="ghost"
          onPress={() => cancelMutation.mutate()}
          loading={cancelMutation.isPending}
          style={{ marginTop: Spacing.md }}
        />
      )}

      <Text style={styles.note}>
        Payments are securely processed by Stripe. Your card details are never stored on our servers.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: Colors.bg },
  content:      { padding: Spacing.lg, paddingBottom: Spacing.xxl },
  close:        { alignSelf: 'flex-end', marginBottom: Spacing.md },
  title:        { fontSize: Typography.xxl, fontFamily: Typography.fontBold, color: Colors.textPrimary, marginBottom: Spacing.lg },
  statusCard:   { marginBottom: Spacing.md },
  statusRow:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.sm },
  planName:     { fontSize: Typography.lg, fontFamily: Typography.fontBold, color: Colors.textPrimary },
  price:        { fontSize: Typography.xl, fontFamily: Typography.fontBold, color: Colors.primary },
  priceSub:     { fontSize: Typography.sm, color: Colors.textSecondary, fontFamily: Typography.fontRegular },
  trialInfo:    { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: Spacing.sm },
  trialText:    { fontSize: Typography.xs, color: Colors.info, fontFamily: Typography.fontMedium },
  renewText:    { fontSize: Typography.xs, color: Colors.textMuted, marginTop: Spacing.xs },
  featuresCard: { marginBottom: Spacing.md },
  featuresTitle:{ fontSize: Typography.base, fontFamily: Typography.fontSemiBold, color: Colors.textPrimary, marginBottom: Spacing.sm },
  featureRow:   { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.xs },
  featureText:  { fontSize: Typography.sm, color: Colors.textSecondary },
  note:         { fontSize: Typography.xs, color: Colors.textMuted, textAlign: 'center', marginTop: Spacing.lg, lineHeight: 18 },
});
