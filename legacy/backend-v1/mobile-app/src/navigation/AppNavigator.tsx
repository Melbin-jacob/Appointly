// src/navigation/AppNavigator.tsx  [i18n version]
import React, { useEffect, useRef } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createStackNavigator } from '@react-navigation/stack';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import Toast from 'react-native-toast-message';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuthStore } from '../store/authStore';
import { registerForPushNotifications } from '../services/notifications';
import { useI18n } from '../i18n';
import { Colors, Typography } from '../theme';

// Screens
import LoginScreen             from '../screens/auth/LoginScreen';
import RegisterScreen          from '../screens/auth/RegisterScreen';
import DashboardScreen         from '../screens/dashboard/DashboardScreen';
import SlotsScreen             from '../screens/slots/SlotsScreen';
import ProfileScreen           from '../screens/profile/ProfileScreen';
import NotificationsScreen     from '../screens/notifications/NotificationsScreen';
import AppointmentDetailScreen from '../screens/appointments/AppointmentDetailScreen';
import SettingsScreen          from '../screens/settings/SettingsScreen';
import LanguageSelectorScreen  from '../screens/settings/LanguageSelectorScreen';

const Tab   = createBottomTabNavigator();
const Stack = createStackNavigator();
const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30000, retry: 1 } },
});

// ── Auth Stack ────────────────────────────────────────────────
function AuthStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Login"    component={LoginScreen} />
      <Stack.Screen name="Register" component={RegisterScreen} />
    </Stack.Navigator>
  );
}

// ── Main Tab Navigator ────────────────────────────────────────
function MainTabs() {
  const { t } = useI18n();
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor: Colors.bgCard,
          borderTopColor:  Colors.border,
          height:          60,
          paddingBottom:   8,
        },
        tabBarActiveTintColor:   Colors.primary,
        tabBarInactiveTintColor: Colors.textMuted,
        tabBarLabelStyle: { fontSize: 11, fontFamily: Typography.fontMedium },
        tabBarIcon: ({ focused, color, size }) => {
          const icons: Record<string, [string, string]> = {
            Dashboard:    ['home',        'home-outline'],
            Slots:        ['time',        'time-outline'],
            Appointments: ['calendar',    'calendar-outline'],
            Settings:     ['settings',    'settings-outline'],
          };
          const [active, inactive] = icons[route.name] || ['circle', 'circle-outline'];
          return <Ionicons name={(focused ? active : inactive) as any} size={size} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Dashboard"    component={DashboardScreen}   options={{ tabBarLabel: t('dashboard.greetingMorning').split(' ')[0] === 'Good' ? 'Home' : t('common.save').split(' ')[0] === 'Save' ? 'Home' : 'Home' }} />
      <Tab.Screen name="Slots"        component={SlotsScreen}        options={{ tabBarLabel: 'Slots' }} />
      <Tab.Screen name="Appointments" component={AppointmentsStack}  options={{ tabBarLabel: 'Bookings' }} />
      <Tab.Screen name="Settings"     component={SettingsStack}      options={{ tabBarLabel: t('settings.title') }} />
    </Tab.Navigator>
  );
}

// ── Appointments Stack ────────────────────────────────────────
function AppointmentsStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="AppointmentsList"  component={require('../screens/appointments/AppointmentsListScreen').default} />
      <Stack.Screen name="AppointmentDetail" component={AppointmentDetailScreen} />
    </Stack.Navigator>
  );
}

// ── Settings Stack ────────────────────────────────────────────
function SettingsStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="SettingsHome"    component={SettingsScreen} />
      <Stack.Screen name="LanguageSelector" component={LanguageSelectorScreen} />
      <Stack.Screen name="Profile"          component={ProfileScreen} />
    </Stack.Navigator>
  );
}

// ── Root App Stack ────────────────────────────────────────────
function RootStack() {
  const { isAuthenticated } = useAuthStore();
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {isAuthenticated ? (
        <>
          <Stack.Screen name="Main"          component={MainTabs} />
          <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ presentation: 'modal' }} />
          <Stack.Screen name="Billing"       component={require('../screens/billing/BillingScreen').default} options={{ presentation: 'modal' }} />
          <Stack.Screen name="ShareLink"     component={require('../screens/profile/ShareLinkScreen').default} options={{ presentation: 'modal' }} />
        </>
      ) : (
        <Stack.Screen name="Auth" component={AuthStack} />
      )}
    </Stack.Navigator>
  );
}

// ── Root ──────────────────────────────────────────────────────
export default function AppNavigator() {
  const { loadSession, isAuthenticated } = useAuthStore();
  const { loadSavedLanguage }            = useI18n();
  const notifListener = useRef<any>();

  useEffect(() => {
    loadSession();
    loadSavedLanguage();  // ← restore saved language on app start
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      registerForPushNotifications().catch(console.warn);

      notifListener.current = Notifications.addNotificationReceivedListener(() => {
        queryClient.invalidateQueries({ queryKey: ['notifications'] });
        queryClient.invalidateQueries({ queryKey: ['appointments'] });
      });

      return () => {
        if (notifListener.current) Notifications.removeNotificationSubscription(notifListener.current);
      };
    }
  }, [isAuthenticated]);

  return (
    <QueryClientProvider client={queryClient}>
      <NavigationContainer>
        <RootStack />
        <Toast />
      </NavigationContainer>
    </QueryClientProvider>
  );
}
