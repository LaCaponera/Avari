import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Image, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Chip, Empty, StatusBadge } from '../../components/ui';
import { api } from '../../lib/api';
import { useSummary } from '../../lib/summary';
import { colors } from '../../lib/theme';

const FILTERS = [
  { key: 'available', label: 'Disponibles' },
  { key: 'reserved', label: 'Apartadas' },
  { key: 'sold', label: 'Vendidas' },
  { key: '', label: 'Todas' },
];

const IG_LABELS = {
  none: 'Falta Instagram',
  failed: 'Instagram falló',
  publishing: 'Publicando…',
  published: 'En Instagram',
  manual: 'En Instagram',
};

export default function InventoryScreen() {
  const router = useRouter();
  const { summary, refresh: refreshSummary } = useSummary();
  const [filter, setFilter] = useState('available');
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const { items } = await api.items(filter);
      setItems(items);
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  }, [filter]);

  // Reload whenever the tab gains focus (e.g. after publishing or selling).
  useFocusEffect(
    useCallback(() => {
      load();
      refreshSummary();
    }, [load, refreshSummary]),
  );

  async function onRefresh() {
    setRefreshing(true);
    await Promise.all([load(), refreshSummary()]);
    setRefreshing(false);
  }

  const count = (key) => (key && summary ? ` (${summary.items[key]})` : '');

  return (
    <View style={styles.screen}>
      <View style={styles.filters}>
        {FILTERS.map((f) => (
          <Chip key={f.key} label={f.label + count(f.key)} selected={filter === f.key} onPress={() => setFilter(f.key)} />
        ))}
      </View>
      {error && <Text style={styles.error}>{error}</Text>}
      <FlatList
        data={items || []}
        keyExtractor={(i) => i.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={{ paddingBottom: 24 }}
        ListEmptyComponent={items && <Empty text={'No hay prendas aquí.\nTocá "Nueva prenda" para publicar.'} />}
        renderItem={({ item }) => (
          <Pressable style={styles.row} onPress={() => router.push(`/item/${item.id}`)}>
            <Image source={{ uri: item.photo.card }} style={styles.photo} />
            <View style={styles.info}>
              <Text style={styles.title} numberOfLines={1}>
                {item.title}
              </Text>
              <Text style={styles.meta}>
                {item.ref} · Talla {item.size}
              </Text>
              <Text style={styles.price}>{item.priceLabel}</Text>
              <View style={styles.tags}>
                <StatusBadge status={item.status} />
                {item.status !== 'sold' && (
                  <Text style={[styles.ig, (item.instagram.status === 'failed' || item.instagram.status === 'none') && styles.igWarn]}>
                    {IG_LABELS[item.instagram.status]}
                  </Text>
                )}
              </View>
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, paddingTop: 12 },
  error: { color: colors.danger, paddingHorizontal: 16, paddingBottom: 8 },
  row: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    marginHorizontal: 12,
    marginBottom: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  photo: { width: 84, aspectRatio: 4 / 5, backgroundColor: colors.line },
  info: { flex: 1, padding: 10, gap: 2 },
  title: { fontSize: 16, fontWeight: '600', color: colors.ink },
  meta: { color: colors.muted },
  price: { color: colors.accent, fontWeight: '700' },
  tags: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  ig: { fontSize: 12, color: colors.muted },
  igWarn: { color: colors.reserved, fontWeight: '600' },
});
