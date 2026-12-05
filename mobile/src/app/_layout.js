import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PrivacyShield, SyncStrip } from '../components/status';
import { AuthProvider, useAuth } from '../lib/auth';
import { SummaryProvider } from '../lib/summary';
import { colors } from '../lib/theme';
import { SyncProvider } from '../viewmodels/SyncProvider';

// Every screen except login requires a session. This runs for deep links too:
// avari://item/12 without a session lands on the login screen.
function AuthGate() {
  const { ready, token } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;
    const onLogin = segments[0] === 'login';
    if (!token && !onLogin) router.replace('/login');
    if (token && onLogin) router.replace('/');
  }, [ready, token, segments, router]);

  if (!ready) {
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
        </SummaryProvider>
      </SyncProvider>
    </AuthProvider>
  );
}
