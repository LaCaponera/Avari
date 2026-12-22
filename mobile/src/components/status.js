// Visual side of the state machine. Screens render <StateBanner state={vm} />
// and never decide by themselves what "offline" or "error" looks like.
import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Platform, StyleSheet, Text, View } from 'react-native';
import { Alert } from '../lib/alert';
import { API_URL } from '../lib/config';
import { colors } from '../lib/theme';
import { Status } from '../viewmodels/remoteState';
import { useSync } from '../viewmodels/SyncProvider';
import { Button, SkeletonRows } from './ui';

export function ago(ts) {
  if (!ts) return '';
  const min = Math.round((Date.now() - ts) / 60000);
  if (min < 1) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  return h < 24 ? `hace ${h} h` : `hace ${Math.round(h / 24)} d`;
}

// Loading (first time) / Error / Offline for one screen's data.
export function StateBanner({ state, onRetry, skeleton }) {
  if (state.status === Status.OFFLINE) {
    return (
      <View style={[styles.banner, styles.offline]} accessibilityRole="alert">
        <Text style={styles.bannerText}>
          {state.data ? `Sin conexión · datos guardados ${ago(state.savedAt)}` : 'Sin conexión y sin datos guardados todavía.'}
        </Text>
      </View>
    );
  }
  if (state.status === Status.ERROR) {
    return (
      <View style={[styles.banner, styles.error]} accessibilityRole="alert">
        <Text style={styles.bannerText}>{state.error}</Text>
        {onRetry && <Button title="Reintentar" variant="secondary" onPress={onRetry} style={styles.retry} />}
      </View>
    );
  }
  if (state.status === Status.LOADING && !state.data) {
    if (skeleton) return <SkeletonRows count={skeleton === true ? 5 : skeleton} />;
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.brand} />
      </View>
    );
  }
  return null;
}

// App-wide strip: outbox waiting / syncing. Lives above the tabs.
// Explains, in plain words, why a pending change did not go through.
function describe(error) {
  if (!error) return null;
  if (error.reason === 'offline') return 'El teléfono no tiene conexión.';
  if (error.reason === 'unreachable') return `El servidor de Avari no respondió (${API_URL}).`;
  if (error.reason === 'slow') return `El servidor responde, pero el envío tardó demasiado (${error.detail}). Con fotos grandes y Wi-Fi lento puede pasar.`;
  if (error.reason === 'failed') return `El servidor responde, pero este envío no llegó${error.detail ? ` (detalle: ${error.detail})` : ''}.`;
  if (error.status) return `El servidor respondió con un error (${error.status}): ${error.message}`;
  return error.message;
}

export function SyncStrip() {
  const { online, pending, syncing, flush, lastError } = useSync();
  async function retry() {
    const report = await flush();
    const why = describe(report?.error);
    if (why) {
      Alert.alert('No se pudo enviar', `${report.error.action ? `«${report.error.action}»\n\n` : ''}${why}\n\nEl cambio sigue guardado en el teléfono y se reintenta solo cada 30 segundos.`);
    }
  }
  if (!pending.length && online) return null;
  const n = pending.length;
  let text;
  const garments = pending.filter((a) => a.kind === 'createItem').length;
  const what = garments === n ? `${n} prenda${n === 1 ? '' : 's'}` : `${n} cambio${n === 1 ? '' : 's'}`;
  if (syncing) text = garments === n ? `Subiendo ${what}… dejá la app abierta` : `Enviando ${what}…`;
  else if (!online) text = n ? `Sin conexión · ${n} cambio${n === 1 ? '' : 's'} se enviará${n === 1 ? '' : 'n'} al volver la señal` : 'Sin conexión · trabajando con datos guardados';
  else text = `${n} cambio${n === 1 ? '' : 's'} pendiente${n === 1 ? '' : 's'}`;
  return (
    <View style={[styles.strip, !online && styles.stripOffline]} accessibilityLiveRegion="polite">
      <Text style={styles.stripText} onPress={online && !syncing ? retry : undefined} accessibilityRole={online && !syncing ? 'button' : undefined}>
        {text}
        {online && !syncing && n ? ' · tocá para reintentar' : ''}
      </Text>
      {online && !syncing && lastError && <Text style={styles.stripWhy}>{describe(lastError)}</Text>}
    </View>
  );
}

// Lifecycle + privacy: when the app goes to the background the OS takes a
// screenshot for the app switcher. Cover the screen first so customer names
// and phone numbers never end up in that snapshot.
export function PrivacyShield() {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setHidden(s !== 'active'));
    return () => sub.remove();
  }, []);
  if (!hidden || Platform.OS === 'web') return null;
  return (
    <View style={styles.shield} pointerEvents="none">
      <Text style={styles.shieldText}>Avari</Text>
    </View>
  );
}

export function QueuedTag() {
  return <Text style={styles.queued}>Pendiente de enviar</Text>;
}

const styles = StyleSheet.create({
  banner: { marginHorizontal: 12, marginTop: 10, borderRadius: 10, padding: 10, gap: 8 },
  offline: { backgroundColor: '#efe8dc' },
  error: { backgroundColor: '#fdecea' },
  bannerText: { color: colors.ink, fontSize: 14 },
  retry: { minHeight: 40 },
  loading: { padding: 32, alignItems: 'center' },
  strip: { backgroundColor: colors.reserved, paddingVertical: 6, paddingHorizontal: 12 },
  stripOffline: { backgroundColor: colors.ink },
  stripText: { color: '#fff', fontSize: 13, textAlign: 'center', fontWeight: '600' },
  stripWhy: { color: '#fff', opacity: 0.85, fontSize: 12, textAlign: 'center', marginTop: 2 },
  shield: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', zIndex: 999 },
  shieldText: { color: colors.brandInk, fontSize: 40, fontFamily: Platform.select({ ios: 'Georgia', default: 'serif' }) },
  queued: { fontSize: 12, color: colors.reserved, fontWeight: '700' },
});
