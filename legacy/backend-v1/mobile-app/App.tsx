// App.tsx — Appointly Mobile Entry Point
import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import * as Font from 'expo-font';
import AppNavigator from './src/navigation/AppNavigator';
import { Colors } from './src/theme';

SplashScreen.preventAutoHideAsync();

export default function App() {
  const [appReady, setAppReady] = useState(false);

  useEffect(() => {
    async function prepare() {
      try {
        await Font.loadAsync({
          'Inter-Regular':   require('./assets/fonts/Inter-Regular.ttf'),
          'Inter-Medium':    require('./assets/fonts/Inter-Medium.ttf'),
          'Inter-SemiBold':  require('./assets/fonts/Inter-SemiBold.ttf'),
          'Inter-Bold':      require('./assets/fonts/Inter-Bold.ttf'),
        });
      } catch (e) {
        console.warn('Font load error:', e);
      } finally {
        setAppReady(true);
      }
    }
    prepare();
  }, []);

  const onLayoutRootView = useCallback(async () => {
    if (appReady) await SplashScreen.hideAsync();
  }, [appReady]);

  if (!appReady) return null;

  return (
    <View style={{ flex: 1, backgroundColor: Colors.bg }} onLayout={onLayoutRootView}>
      <AppNavigator />
    </View>
  );
}
