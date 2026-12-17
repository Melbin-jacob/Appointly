// src/theme/index.ts
// Appointly Design System — Premium dark-first theme

export const Colors = {
  // Brand
  primary:      '#6C63FF',   // violet
  primaryLight: '#8B85FF',
  primaryDark:  '#4B44CC',
  accent:       '#FF6584',   // coral accent

  // Backgrounds
  bg:           '#0F0F14',   // near-black
  bgCard:       '#1A1A24',
  bgElevated:   '#22222F',
  bgInput:      '#1E1E2A',

  // Text
  textPrimary:  '#F0F0FF',
  textSecondary:'#9898B0',
  textMuted:    '#5A5A70',

  // Status
  success:      '#22D3A5',
  warning:      '#FFB547',
  error:        '#FF5C5C',
  info:         '#5CB8FF',

  // Border
  border:       '#2A2A38',
  borderLight:  '#35354A',

  // Misc
  white:        '#FFFFFF',
  black:        '#000000',
  overlay:      'rgba(0,0,0,0.6)',
  starGold:     '#FFD700',
};

export const Spacing = {
  xs:  4,
  sm:  8,
  md:  16,
  lg:  24,
  xl:  32,
  xxl: 48,
};

export const Radius = {
  sm:   8,
  md:   12,
  lg:   16,
  xl:   24,
  full: 9999,
};

export const Typography = {
  // Font families (loaded via expo-font)
  fontRegular:  'Inter-Regular',
  fontMedium:   'Inter-Medium',
  fontSemiBold: 'Inter-SemiBold',
  fontBold:     'Inter-Bold',

  // Sizes
  xs:   11,
  sm:   13,
  base: 15,
  md:   17,
  lg:   20,
  xl:   24,
  xxl:  30,
  hero: 38,
};

export const Shadows = {
  card: {
    shadowColor:   '#6C63FF',
    shadowOffset:  { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius:  12,
    elevation:     8,
  },
  glow: {
    shadowColor:   '#6C63FF',
    shadowOffset:  { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius:  20,
    elevation:     12,
  },
};

export default { Colors, Spacing, Radius, Typography, Shadows };
