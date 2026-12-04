// Inventory. View only: data, states and filters come from useInventoryViewModel.
import { useRouter } from 'expo-router';
import { FlatList, Image, Pressable, RefreshControl, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { QueuedTag, StateBanner } from '../../components/status';
import { Chip, Empty, StatusBadge } from '../../components/ui';
import { colors } from '../../lib/theme';
import { useInventoryViewModel } from '../../viewmodels/useInventoryViewModel';

const IG_LABELS = { none: 'Falta Instagram', failed: 'Instagram falló', publishing: 'Publicando…', published: 'En Instagram', manual: 'En Instagram' };

export default function InventoryScreen() {
  const router = useRouter();
  const vm = useInventoryViewModel();
  // Rotation / tablets: two columns when there is room.
  const { width } = useWindowDimensions();
  const columns = width >= 700 ? 2 : 1;

  return (
    <View style={styles.screen}>
      <View style={styles.filters}>
        {vm.filters.map((f) => (
          <Chip key={f.key} label={f.label} selected={f.selected} onPress={() => vm.setFilter(f.key)} />
        ))}
      </View>
      <StateBanner state={vm} onRetry={vm.reload} />
      {vm.waitingNew > 0 && (
        <Text style={styles.waiting}>
          {vm.waitingNew} prenda{vm.waitingNew === 1 ? '' : 's'} nueva{vm.waitingNew === 1 ? '' : 's'} se publicará{vm.waitingNew === 1 ? '' : 'n'} al volver la señal.
        </Text>
      )}
      <FlatList
        key={columns} // FlatList must remount when the column count changes
        numColumns={columns}
        data={vm.items || []}
        keyExtractor={(i) => String(i.id)}
        refreshControl={<RefreshControl refreshing={vm.refreshing} onRefresh={vm.refresh} />}
        contentContainerStyle={{ paddingBottom: 24, paddingTop: 4 }}
        ListEmptyComponent={vm.items && <Empty text={'No hay prendas aquí.\nTocá "Nueva prenda" para publicar.'} />}
        renderItem={({ item }) => (
          <Pressable style={[styles.row, columns > 1 && styles.half]} onPress={() => router.push(`/item/${item.id}`)} accessibilityRole="button">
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
                {item.queued && <QueuedTag />}
                {item.status !== 'sold' && !item.queued && (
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
  waiting: { marginHorizontal: 12, marginTop: 8, color: colors.reserved, fontWeight: '600' },
  filters: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, paddingTop: 12 },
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
  half: { flex: 1, marginHorizontal: 6 },
  photo: { width: 84, aspectRatio: 4 / 5, backgroundColor: colors.line },
  info: { flex: 1, padding: 10, gap: 2 },
  title: { fontSize: 16, fontWeight: '600', color: colors.ink },
  meta: { color: colors.muted },
  price: { color: colors.accent, fontWeight: '700' },
  tags: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  ig: { fontSize: 12, color: colors.muted },
  igWarn: { color: colors.reserved, fontWeight: '600' },
});
