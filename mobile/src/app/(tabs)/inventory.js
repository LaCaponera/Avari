// Inventory. View only: data, states, filters and the bulk-offer selection
// come from useInventoryViewModel. Long-press a garment to start selecting.
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { FlatList, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Alert } from '../../lib/alert';
import { SafeAreaView } from 'react-native-safe-area-context';
import { QueuedTag, StateBanner } from '../../components/status';
import { Button, Chip, Empty, StatusBadge } from '../../components/ui';
import { cordobas } from '../../lib/money';
import { colors, type } from '../../lib/theme';

const EMPTY = {
  available: { icon: 'shirt-outline', title: 'Nada disponible', text: 'Publicá una prenda y aparece aquí y en la web al instante.', action: 'Nueva prenda' },
  reserved: { icon: 'time-outline', title: 'Sin apartados', text: 'Cuando alguien aparte una prenda desde la web, la ves aquí.' },
  sold: { icon: 'bag-check-outline', title: 'Todavía no hay ventas', text: 'Las prendas vendidas quedan aquí con su precio final.' },
  '': { icon: 'shirt-outline', title: 'Inventario vacío', text: 'Empezá por la primera prenda: la cámara te guía.', action: 'Nueva prenda' },
};
const BULK = [10, 20, 30, 50];
import { useInventoryViewModel } from '../../viewmodels/useInventoryViewModel';

const IG_LABELS = { none: 'Falta Instagram', failed: 'Instagram falló', publishing: 'Publicando…', published: 'En Instagram', manual: 'En Instagram' };

export default function InventoryScreen() {
  const router = useRouter();
  const vm = useInventoryViewModel();
  // Rotation / tablets: two columns when there is room.
  const { width } = useWindowDimensions();
  const columns = width >= 700 ? 2 : 1;
  const empty = EMPTY[vm.filter] || EMPTY[''];

  function askBulk() {
    const n = vm.selected.size;
    Alert.alert(`Oferta para ${n} prenda${n === 1 ? '' : 's'}`, 'Dura una semana. Cada prenda muestra el lazo rojo en la web.', [
      ...BULK.map((p) => ({
        text: `−${p}%`,
        onPress: async () => {
          const r = await vm.bulkOffer(p, 7);
          if (r.failed.length) Alert.alert('Algunas no se pudieron', r.failed.join('\n'));
          else if (r.queued) Alert.alert('Guardado sin conexión', `${r.queued} oferta${r.queued === 1 ? '' : 's'} se enviará${r.queued === 1 ? '' : 'n'} al volver la señal.`);
        },
      })),
      { text: 'Cancelar', style: 'cancel' },
    ]);
  }

  return (
    <View style={styles.screen}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={styles.filters}>
        {vm.filters.map((f) => (
          <Chip key={f.key} label={f.label} selected={f.selected} onPress={() => vm.setFilter(f.key)} />
        ))}
      </ScrollView>
      <StateBanner state={vm} onRetry={vm.reload} skeleton={6} />
      {vm.filter === 'available' && !vm.selecting && (vm.items?.length || 0) > 1 && (
        <Text style={styles.tip}>Mantené presionada una prenda para elegir varias y ponerlas en oferta.</Text>
      )}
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
        contentContainerStyle={{ paddingBottom: vm.selecting ? 110 : 24, paddingTop: 4 }}
        ListEmptyComponent={vm.items && <Empty {...empty} onAction={() => router.navigate('/new')} />}
        renderItem={({ item }) => {
          const on = vm.selected.has(item.id);
          return (
            <Pressable
              style={({ pressed }) => [styles.row, columns > 1 && styles.half, on && styles.rowOn, pressed && { opacity: 0.85 }]}
              onPress={() => (vm.selecting ? vm.toggle(item) : router.push(`/item/${item.id}`))}
              onLongPress={() => vm.toggle(item)}
              delayLongPress={350}
              accessibilityRole={vm.selecting ? 'checkbox' : 'button'}
              accessibilityState={vm.selecting ? { checked: on, disabled: !vm.selectable(item) } : undefined}
              accessibilityHint={vm.selecting ? undefined : 'Mantené presionado para elegir varias'}
            >
              <Image source={{ uri: item.photo.card }} style={styles.photo} />
              {vm.selecting && (
                <View style={[styles.check, on && styles.checkOn, !vm.selectable(item) && { opacity: 0.3 }]}>
                  {on && <Ionicons name="checkmark" size={16} color={colors.paper} />}
                </View>
              )}
              <View style={styles.info}>
                <Text style={styles.title} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={styles.meta}>
                  {item.ref} · Talla {item.size}
                </Text>
                <Text style={[styles.price, item.offerSettings?.active && { color: colors.offer }]}>
                  {item.priceLabel}
                  {item.offerSettings?.active ? <Text style={styles.was}>  {cordobas(item.listPriceCordobas)}</Text> : null}
                </Text>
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
          );
        }}
      />
      {vm.selecting && (
        <SafeAreaView edges={['bottom']} style={styles.bulkBar}>
          <View style={styles.bulkRow}>
            <Pressable onPress={vm.clearSelection} hitSlop={10} accessibilityRole="button" accessibilityLabel="Cancelar selección">
              <Ionicons name="close" size={24} color={colors.paper} />
            </Pressable>
            <Text style={styles.bulkText}>
              {vm.selected.size} elegida{vm.selected.size === 1 ? '' : 's'}
            </Text>
            <Pressable onPress={vm.selectAll} hitSlop={10} accessibilityRole="button">
              <Text style={styles.bulkAll}>Todas</Text>
            </Pressable>
          </View>
          <Button title="Poner en oferta" variant="primary" icon="pricetag" loading={vm.bulkBusy} onPress={askBulk} />
        </SafeAreaView>
      )}
    </View>
  );
}


const styles = StyleSheet.create({
  screen: { flex: 1 },
  waiting: { marginHorizontal: 12, marginTop: 8, color: colors.reserved, fontWeight: '600' },
  filters: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 4 },
  tip: { ...type.meta, fontSize: 13, marginHorizontal: 14, marginBottom: 8 },
  rowOn: { borderColor: colors.ink, borderWidth: 2 },
  check: { position: 'absolute', top: 8, left: 8, width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: colors.paper, backgroundColor: 'rgba(30,28,26,0.35)', alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  was: { color: colors.muted, textDecorationLine: 'line-through', fontWeight: '400', fontSize: 13 },
  bulkBar: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.ink, paddingHorizontal: 16, paddingTop: 12, gap: 10 },
  bulkRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingBottom: 2 },
  bulkText: { flex: 1, color: colors.paper, fontSize: 16, fontWeight: '600' },
  bulkAll: { color: colors.paper, fontSize: 15, textDecorationLine: 'underline' },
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
  price: { color: colors.ink, fontWeight: '700', fontVariant: ['tabular-nums'] },
  tags: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  ig: { fontSize: 12, color: colors.muted },
  igWarn: { color: colors.reserved, fontWeight: '600' },
});
