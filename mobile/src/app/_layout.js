import { useFonts } from 'expo-font';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PrivacyShield, SyncStrip } from '../components/status';
import { AlertHost } from '../lib/alert';
import { AuthProvider, useAuth } from '../lib/auth';
import { SummaryProvider } from '../lib/summary';
import { colors, FONT_FILES, fonts } from '../lib/theme';
import { SyncProvider } from '../viewmodels/SyncProvider';

// The brand splash (red, AVARI) stays until the session and fonts are ready,
// so the first thing on screen is never a blank or half-styled frame.
SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ duration: 250, fade: true });

// Every screen except login requires a session. This runs for deep links too:
// avari://item/12 without a session lands on the login screen.
function AuthGate() {
  const { ready, token } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  // A font that fails to load is not worth blocking the app: carry on.
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  const shown = ready && (fontsLoaded || fontError);

  useEffect(() => {
    if (shown) SplashScreen.hideAsync().catch(() => {});
  }, [shown]);

  useEffect(() => {
    if (!ready) return;
    const onLogin = segments[0] === 'login';
    if (!token && !onLogin) router.replace('/login');
    if (token && onLogin) router.replace('/');
  }, [ready, token, segments, router]);

  if (!shown) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.paper }}>
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  }

  return (
    <>
      {token && (
        <SafeAreaView edges={['top']} style={{ backgroundColor: colors.brand }}>
          <SyncStrip />
        </SafeAreaView>
      )}
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.brand },
          headerTintColor: colors.brandInk,
          headerTitleStyle: { fontFamily: fonts.serif, fontSize: 21, fontWeight: '400' },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.paper },
          headerBackTitle: 'Atrás',
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="item/[id]" options={{ title: 'Prenda' }} />
        <Stack.Screen name="purchase/[id]" options={{ title: 'Paca' }} />
        <Stack.Screen name="purchase/new" options={{ title: 'Nueva paca', presentation: 'modal' }} />
        <Stack.Screen name="expense/new" options={{ title: 'Nuevo gasto', presentation: 'modal' }} />
        <Stack.Screen name="finance/missing" options={{ title: 'Prendas sin costo' }} />
        <Stack.Screen name="account/password" options={{ title: 'Cambiar contraseña' }} />
        <Stack.Screen name="account/lists" options={{ title: 'Mis listas' }} />
        <Stack.Screen name="capital/index" options={{ title: 'Capital' }} />
        <Stack.Screen name="capital/move" options={{ title: 'Capital' }} />
        <Stack.Screen name="sale/new" options={{ title: 'Venta fuera de Avari' }} />
        <Stack.Screen name="+not-found" options={{ title: 'No encontrado' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <SyncProvider>
        <SummaryProvider>
          <StatusBar style="light" />
          <AuthGate />
          <PrivacyShield />
          <AlertHost />
        </SummaryProvider>
      </SyncProvider>
    </AuthProvider>
  );
}
