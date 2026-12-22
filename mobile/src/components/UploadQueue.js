// The upload queue on "Nueva": garments already published from this phone
// that are still going up. The owner keeps photographing the next piece while
// these upload one after another (see SyncProvider / data/sync.js).
import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../lib/theme';
import { useSync } from '../viewmodels/SyncProvider';

export function UploadQueue() {
  const { pending, sendingId, online, lastError, flush, syncing } = useSync();
  const garments = pending.filter((a) => a.kind === 'createItem');
  if (!garments.length) return null;
  const stuck = !syncing && online && lastError;
  return (
    <View style={styles.box} accessibilityLiveRegion="polite">
      <Text style={styles.title}>
        {garments.length === 1 ? 'Subiendo 1 prenda' : `Subiendo ${garments.length} prendas`} · podés seguir cargando
      </Text>
      {garments.map((a) => {
        const now = a.id === sendingId;
        const state = now ? 'Subiendo…' : !online ? 'Esperando señal' : stuck ? 'Reintentando' : 'En espera';
        const title = a.payload?.title || a.label?.replace(/^Publicar\s*/, '') || 'Prenda';
        return (
          <View key={a.id} style={styles.row}>
            {now ? <ActivityIndicator size="small" color={colors.brand} /> : <Ionicons name={online ? 'time-outline' : 'cloud-offline-outline'} size={18} color={colors.muted} />}
            <Text style={styles.name} numberOfLines={1}>
              {title}
              {a.payload?.price ? ` · C$${Number(a.payload.price).toLocaleString('en-US')}` : ''}
            </Text>
            <Text style={[styles.state, now && styles.stateNow]}>{state}</Text>
          </View>
        );
      })}
      {stuck ? (
        <Pressable onPress={flush} accessibilityRole="button" style={styles.retry}>
          <Text style={styles.retryText}>No se pudo subir. Tocá para reintentar ahora</Text>
        </Pressable>
      ) : (
        <Text style={styles.hint}>Dejá la app abierta hasta que termine. Si se cierra, sigue al volver a abrirla.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 14, padding: 12, marginBottom: 14, gap: 8 },
  title: { fontWeight: '700', color: colors.ink, fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 28 },
  name: { flex: 1, color: colors.ink, fontSize: 15 },
  state: { color: colors.muted, fontSize: 13 },
  stateNow: { color: colors.brand, fontWeight: '600' },
  hint: { color: colors.muted, fontSize: 12 },
  retry: { paddingVertical: 6 },
  retryText: { color: colors.brand, fontWeight: '600', fontSize: 13 },
});
