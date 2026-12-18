import { type NativeTheme, nativeThemes } from '@appointly/ui-tokens';
import { useColorScheme } from 'react-native';

/** Light/dark theme from the shared tokens (D-07). */
export function useTheme(): NativeTheme {
  return useColorScheme() === 'dark' ? nativeThemes.dark : nativeThemes.light;
}
