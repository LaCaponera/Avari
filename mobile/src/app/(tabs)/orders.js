// Pending reservations from the website. A reservation is NOT a payment:
// Daniel confirms only after checking the bank or receiving the cash.
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Image, Linking, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Button, Chip, Empty } from '../../components/ui';
import { api } from '../../lib/api';
import { useSummary } from '../../lib/summary';
import { colors } from '../../lib/theme';

const FILTERS = [
  { key: 'pending', label: 'Pendientes' },
  { key: 'confirmed', label: 'Confirmados' },
  { key: 'cancelled', label: 'Cancelados' },
];
const METHOD = { transfer: 'Transferencia / depósito', cash: 'Efectivo al retirar' };
const POLL_MS = 15000;

function timeAgo(date) {
  const minutes = Math.round((Date.now() - new Date(date).getTime()) / 60000);
  if (minutes < 1) return 'ahora';
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  return `hace ${Math.round(hours / 24)} d`;
}

export default function OrdersScreen() {
  const { refresh: refreshSummary } = useSummary();
  const [filter, setFilter] = useState('pending');
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    try {
      const { orders } = await api.orders(filter);
      setOrders(orders);
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  }, [filter]);

  // Refresh while this tab is open, so new reservations appear by themselves.
  useFocusEffect(
    useCallback(() => {
      load();
      const timer = setInterval(load, POLL_MS);
      return () => clearInterval(timer);
    }, [load]),
  );

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  function act(order, action) {
    const confirm = action === 'confirm';
    const title = confirm ? '¿Confirmar el pago?' : '¿Liberar la prenda?';
    const message = confirm
      ? order.paymentMethod === 'transfer'
        ? `Confirmá solo si ya verificaste el depósito de ${order.priceLabel} en tu cuenta. ${order.itemRef} quedará como vendida.`
        : `Confirmá cuando recibas ${order.priceLabel} en efectivo. ${order.itemRef} quedará como vendida.`
      : `El apartado de ${order.customerName} se cancela y ${order.itemRef} vuelve a estar disponible en la web.`;
    Alert.alert(title, message, [
      { text: 'Volver', style: 'cancel' },
      {
        text: confirm ? 'Confirmar venta' : 'Liberar',
        style: confirm ? 'default' : 'destructive',
        onPress: async () => {
          setBusyId(order.id);
          try {
            await (confirm ? api.confirmOrder(order.id) : api.cancelOrder(order.id));
            await Promise.all([load(), refreshSummary()]);
          } catch (e) {
            Alert.alert('No se pudo completar', e.message);
            load();
          } finally {
            setBusyId(null);
          }
        },
      },
    ]);
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.filters}>
        {FILTERS.map((f) => (
          <Chip key={f.key} label={f.label} selected={filter === f.key} onPress={() => setFilter(f.key)} />
        ))}
      </View>
      {error && <Text style={styles.error}>{error}</Text>}
      <FlatList
        data={orders || []}
        keyExtractor={(o) => o.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={{ paddingBottom: 24 }}
        ListEmptyComponent={orders && <Empty text={filter === 'pending' ? 'No hay apartados pendientes.' : 'Nada por aquí todavía.'} />}
        renderItem={({ item: order }) => (
          <View style={styles.card}>
            <View style={styles.top}>
              {order.photo && <Image source={{ uri: order.photo.card }} style={styles.photo} />}
              <View style={{ flex: 1 }}>
                <Text style={styles.title} numberOfLines={1}>
                  {order.itemTitle}
                </Text>
                <Text style={styles.meta}>
                  {order.itemRef} · Pedido {order.code}
                </Text>
                <Text style={styles.price}>{order.priceLabel}</Text>
                <Text style={styles.meta}>{timeAgo(order.createdAt)}</Text>
              </View>
            </View>

            <View style={styles.customer}>
              <Text style={styles.customerName}>{order.customerName}</Text>
              <Pressable onPress={() => Linking.openURL(order.customerWhatsappUrl)}>
                <Text style={styles.link}>WhatsApp +{order.customerPhone}</Text>
              </Pressable>
              <Text style={styles.meta}>Pago: {METHOD[order.paymentMethod]}</Text>
              {order.customerNote ? <Text style={styles.note}>“{order.customerNote}”</Text> : null}
            </View>

            {order.status === 'pending' && (
              <View style={styles.actions}>
                <Button title="Liberar" variant="danger" onPress={() => act(order, 'cancel')} disabled={busyId === order.id} style={{ flex: 1 }} />
                <Button title="Confirmar pago" onPress={() => act(order, 'confirm')} loading={busyId === order.id} style={{ flex: 2 }} />
              </View>
            )}
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  filters: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, paddingTop: 12 },
  error: { color: colors.danger, paddingHorizontal: 16, paddingBottom: 8 },
  card: {
    backgroundColor: colors.surface,
    marginHorizontal: 12,
    marginBottom: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 12,
    gap: 10,
  },
  top: { flexDirection: 'row', gap: 12 },
  photo: { width: 64, aspectRatio: 4 / 5, borderRadius: 8, backgroundColor: colors.line },
  title: { fontSize: 16, fontWeight: '600', color: colors.ink },
  meta: { color: colors.muted, fontSize: 13 },
  price: { color: colors.accent, fontWeight: '700' },
  customer: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10, gap: 2 },
  customerName: { fontWeight: '600', fontSize: 15 },
  link: { color: colors.whatsapp, fontWeight: '600' },
  note: { color: colors.ink, fontStyle: 'italic' },
  actions: { flexDirection: 'row', gap: 10 },
});
