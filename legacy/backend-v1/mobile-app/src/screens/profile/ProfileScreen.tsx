// src/screens/profile/ProfileScreen.tsx
import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, Image, Switch,
} from 'react-native';
import { useForm, Controller } from 'react-hook-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { businessAPI } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { Button, Input, Card, StarRating, Divider } from '../../components/common';
import { Colors, Spacing, Typography, Radius } from '../../theme';

export default function ProfileScreen({ navigation }: any) {
  const { business, refreshBusiness, logout } = useAuthStore();
  const queryClient = useQueryClient();
  const [showPricing, setShowPricing] = useState(business?.show_pricing_tab || false);

  const { control, handleSubmit, formState: { errors, isDirty, isSubmitting } } = useForm({
    defaultValues: {
      business_name: business?.business_name || '',
      address:       business?.address       || '',
      phone:         business?.phone         || '',
      description:   business?.description   || '',
      pricing_info:  business?.pricing_info  || '',
      google_maps_link: business?.google_maps_link || '',
    },
  });

  const updateMutation = useMutation({
    mutationFn: (data: any) => businessAPI.updateMe({ ...data, show_pricing_tab: showPricing }),
    onSuccess:  () => {
      refreshBusiness();
      Toast.show({ type: 'success', text1: 'Profile updated!' });
    },
    onError: () => Toast.show({ type: 'error', text1: 'Failed to update profile' }),
  });

  const uploadLogo = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled) {
      const uri  = result.assets[0].uri;
      const form = new FormData();
      form.append('logo', { uri, name: 'logo.jpg', type: 'image/jpeg' } as any);
      try {
        await businessAPI.uploadLogo(form);
        await refreshBusiness();
        Toast.show({ type: 'success', text1: 'Logo updated!' });
      } catch {
        Toast.show({ type: 'error', text1: 'Logo upload failed' });
      }
    }
  };

  const bookingUrl = `https://appointly.com/book/${business?.profile_slug}`;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>

      {/* Logo Section */}
      <Card style={styles.logoCard}>
        <TouchableOpacity style={styles.logoWrapper} onPress={uploadLogo}>
          {business?.logo_url ? (
            <Image source={{ uri: business.logo_url }} style={styles.logo} />
          ) : (
            <View style={styles.logoPlaceholder}>
              <Ionicons name="business-outline" size={36} color={Colors.primary} />
            </View>
          )}
          <View style={styles.logoEditBadge}>
            <Ionicons name="camera" size={14} color={Colors.white} />
          </View>
        </TouchableOpacity>
        <View style={styles.logoInfo}>
          <Text style={styles.businessName}>{business?.business_name}</Text>
          <Text style={styles.slug}>appointly.com/book/{business?.profile_slug}</Text>
          <View style={styles.ratingRow}>
            <StarRating rating={Math.round(business?.avg_rating || 0)} />
            <Text style={styles.ratingText}>
              {business?.avg_rating?.toFixed(1) || '0.0'} ({business?.total_reviews || 0} reviews)
            </Text>
          </View>
        </View>
      </Card>

      {/* Booking Link Copy */}
      <Card style={styles.linkCard} onPress={() => navigation.navigate('ShareLink')}>
        <View style={styles.linkRow}>
          <Ionicons name="link-outline" size={18} color={Colors.primary} />
          <Text style={styles.linkText} numberOfLines={1}>{bookingUrl}</Text>
          <Ionicons name="copy-outline" size={16} color={Colors.textMuted} />
        </View>
        <Text style={styles.linkHint}>Tap to copy or share your booking link</Text>
      </Card>

      <Divider />

      {/* Edit Form */}
      <Text style={styles.sectionTitle}>Business Details</Text>

      <Controller control={control} name="business_name"
        render={({ field: { onChange, value } }) => (
          <Input label="Business name" value={value} onChangeText={onChange}
            icon={<Ionicons name="business-outline" size={18} color={Colors.textMuted} />}
          />
        )}
      />
      <Controller control={control} name="address"
        render={({ field: { onChange, value } }) => (
          <Input label="Address" value={value} onChangeText={onChange}
            icon={<Ionicons name="location-outline" size={18} color={Colors.textMuted} />}
          />
        )}
      />
      <Controller control={control} name="phone"
        render={({ field: { onChange, value } }) => (
          <Input label="Phone" value={value} onChangeText={onChange} keyboardType="phone-pad"
            icon={<Ionicons name="call-outline" size={18} color={Colors.textMuted} />}
          />
        )}
      />
      <Controller control={control} name="description"
        render={({ field: { onChange, value } }) => (
          <Input label="Description" value={value} onChangeText={onChange}
            placeholder="Tell customers about your business..."
            multiline numberOfLines={3}
          />
        )}
      />
      <Controller control={control} name="google_maps_link"
        render={({ field: { onChange, value } }) => (
          <Input label="Google Maps link (for profile discovery)"
            value={value} onChangeText={onChange}
            placeholder="https://maps.google.com/..."
            keyboardType="url"
            icon={<Ionicons name="map-outline" size={18} color={Colors.textMuted} />}
          />
        )}
      />

      <Divider />

      {/* Pricing Tab Toggle */}
      <View style={styles.toggleRow}>
        <View>
          <Text style={styles.toggleLabel}>Show pricing tab</Text>
          <Text style={styles.toggleSub}>Display pricing on your public profile</Text>
        </View>
        <Switch
          value={showPricing}
          onValueChange={setShowPricing}
          trackColor={{ false: Colors.bgElevated, true: Colors.primary + '88' }}
          thumbColor={showPricing ? Colors.primary : Colors.textMuted}
        />
      </View>

      {showPricing && (
        <Controller control={control} name="pricing_info"
          render={({ field: { onChange, value } }) => (
            <Input label="Pricing information" value={value} onChangeText={onChange}
              placeholder="e.g. Haircut $30, Beard trim $15..."
              multiline numberOfLines={4}
            />
          )}
        />
      )}

      <Button
        title="Save Changes"
        onPress={handleSubmit((data) => updateMutation.mutate(data))}
        loading={updateMutation.isPending}
        style={{ marginTop: Spacing.md }}
      />

      <Divider />

      {/* Logout */}
      <Button
        title="Sign Out"
        onPress={logout}
        variant="ghost"
        style={{ marginTop: Spacing.sm }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: Colors.bg },
  content:      { padding: Spacing.lg, paddingBottom: Spacing.xxl },
  logoCard:     { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, marginBottom: Spacing.md },
  logoWrapper:  { position: 'relative' },
  logo:         { width: 72, height: 72, borderRadius: 36, borderWidth: 2, borderColor: Colors.primary },
  logoPlaceholder: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: Colors.primary + '22', alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: Colors.primary + '44', borderStyle: 'dashed',
  },
  logoEditBadge: {
    position: 'absolute', bottom: 0, right: 0,
    width: 24, height: 24, borderRadius: 12,
    backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center',
  },
  logoInfo:     { flex: 1 },
  businessName: { fontSize: Typography.lg, fontFamily: Typography.fontBold, color: Colors.textPrimary },
  slug:         { fontSize: Typography.xs, color: Colors.textMuted, marginTop: 2 },
  ratingRow:    { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, marginTop: 4 },
  ratingText:   { fontSize: Typography.xs, color: Colors.textSecondary },
  linkCard:     { marginBottom: Spacing.sm },
  linkRow:      { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  linkText:     { flex: 1, fontSize: Typography.xs, color: Colors.primary, fontFamily: Typography.fontMedium },
  linkHint:     { fontSize: 11, color: Colors.textMuted, marginTop: 4 },
  sectionTitle: { fontSize: Typography.md, fontFamily: Typography.fontSemiBold, color: Colors.textPrimary, marginBottom: Spacing.md },
  toggleRow:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.md },
  toggleLabel:  { fontSize: Typography.base, color: Colors.textPrimary, fontFamily: Typography.fontMedium },
  toggleSub:    { fontSize: Typography.xs, color: Colors.textMuted, marginTop: 2 },
});
