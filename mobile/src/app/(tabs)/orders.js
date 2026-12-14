// Reservations from the website. View only: useOrdersViewModel does the work.
// A reservation is NOT a payment: confirm only after checking the money.
import { FlatList, Image, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Alert } from '../../lib/alert';
import { usePrompt } from '../../components/PromptModal';
import { ago, QueuedTag, StateBanner } from '../../components/status';
import { SlideToConfirm } from '../../components/SlideToConfirm';
import { Button, Chip, Empty } from '../../components/ui';
import { colors } from '../../lib/theme';
import { useOrdersViewModel } from '../../viewmodels/useOrdersViewModel';

const METHOD = { transfer: 'Transferencia / depósito', cash: 'Efectivo al retirar' };

export default function OrdersScreen() {
  const vm = useOrdersViewModel();
  const prompt = usePrompt();
  const { width } = useWindowDimensions();
  const columns = width >= 700 ? 2 : 1;

  // Confirming moves money: a swipe (no accidental taps), then the amount.
  async function confirmPaid(order) {
    try {
      const paid = await prompt.ask({
        title: '¿Cuánto recibiste?',
        message:
          order.paymentMethod === 'transfer'
            ? `Confirmá solo si ya viste el depósito en tu cuenta. Precio apartado: ${order.priceLabel}.`
            : `Precio apartado: ${order.priceLabel}. ${order.itemRef} quedará como vendida.`,
        initial: order.priceCordobas,
        confirm: 'Confirmar',
      });
      if (paid === null) return;
      const { queued } = await vm.confirm(order, paid);
      if (queued) Alert.alert('Guardado sin conexión', 'Se enviará solo cuando vuelva la señal.');
    } catch (e) {
      Alert.alert('No se pudo completar', e.message);
      vm.reload();
    }
  }

  function ask(order, action) {
    const confirm = action === 'confirm';
    const message = confirm
      ? order.paymentMethod === 'transfer'
        ? `Confirmá solo si ya verificaste el depósito de ${order.priceLabel} en tu cuenta. ${order.itemRef} quedará como vendida.`
        : `Confirmá cuando recibas ${order.priceLabel} en efectivo. ${order.itemRef} quedará como vendida.`
      : `El apartado de ${order.customerName} se cancela y ${order.itemRef} vuelve a estar disponible en la web.`;
    Alert.alert(confirm ? '¿Confirmar el pago?' : '¿Liberar la prenda?', message, [
      { text: 'Volver', style: 'cancel' },
      {
        text: confirm ? 'Confirmar venta' : 'Liberar',
        style: confirm ? 'default' : 'destructive',
        onPress: async () => {
          try {
            let paid;
            if (confirm) {
              // Haggling: what the customer actually paid (default: the agreed price).
              paid = await prompt.ask({ title: '¿Cuánto recibiste?', message: `Precio apartado: ${order.priceLabel}`, initial: order.priceCordobas, confirm: 'Confirmar' });
              if (paid === null) return;
            }
            const { queued } = await (confirm ? vm.confirm(order, paid) : vm.cancel(order));
            if (queued) Alert.alert('Guardado sin conexión', 'Se enviará solo cuando vuelva la señal.');
          } catch (e) {
            Alert.alert('No se pudo completar', e.message);
            vm.reload();
          }
        },
      },
    ]);
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={styles.filters}>
        {vm.filters.map((f) => (
          <Chip key={f.key} label={f.label} selected={f.selected} onPress={() => vm.setFilter(f.key)} />
        ))}
      </ScrollView>
      <StateBanner state={vm} onRetry={vm.reload} skeleton={3} />
      <FlatList
        key={columns}
        numColumns={columns}
        data={vm.orders || []}
        keyExtractor={(o) => String(o.id)}
        refreshControl={<RefreshControl refreshing={vm.refreshing} onRefresh={vm.refresh} />}
        contentContainerStyle={{ paddingBottom: 24, paddingTop: 4 }}
        ListEmptyComponent={
          vm.orders &&
          (vm.filter === 'pending' ? (
            <Empty icon="checkmark-done-outline" title="Todo al día" text="No hay apartados esperando. Cuando alguien aparte desde la web, te aparece aquí." />
          ) : (
            <Empty icon="file-tray-outline" text="Nada por aquí todavía." />
          ))
        }
        renderItem={({ item: order }) => (
          <View style={[styles.card, columns > 1 && styles.half]}>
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
                <Text style={styles.meta}>{ago(new Date(order.createdAt).getTime())}</Text>
                {order.queued && <QueuedTag />}
              </View>
            </View>

            <View style={styles.customer}>
              <Text style={styles.customerName}>{order.customerName}</Text>
              <Pressable onPress={() => Linking.openURL(order.customerWhatsappUrl)} accessibilityRole="link">
                <Text style={styles.link}>WhatsApp +{order.customerPhone}</Text>
              </Pressable>
              <Text style={styles.meta}>Pago: {METHOD[order.paymentMethod]}</Text>
              {order.customerNote ? <Text style={styles.note}>“{order.customerNote}”</Text> : null}
            </View>

            {order.status === 'pending' && !order.queued && (
              <View style={styles.actions}>
                <SlideToConfirm label="Deslizá: ya me pagó" onConfirm={() => confirmPaid(order)} disabled={vm.busyId === order.id} />
                <Button title="Liberar" variant="danger" onPress={() => ask(order, 'cancel')} disabled={vm.busyId === order.id} />
              </View>
            )}
          </View>
        )}
      />
      {prompt.element}
    </View>
  );
}

const styles = StyleSheet.create({
  filters: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 4 },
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
  half: { flex: 1, marginHorizontal: 6 },
  top: { flexDirection: 'row', gap: 12 },
  photo: { width: 64, aspectRatio: 4 / 5, borderRadius: 8, backgroundColor: colors.line },
  title: { fontSize: 16, fontWeight: '600', color: colors.ink },
  meta: { color: colors.muted, fontSize: 13 },
  price: { color: colors.ink, fontWeight: '700', fontVariant: ['tabular-nums'] },
  customer: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10, gap: 2 },
  customerName: { fontWeight: '600', fontSize: 15 },
  link: { color: colors.whatsapp, fontWeight: '600' },
  note: { color: colors.ink, fontStyle: 'italic' },
  actions: { gap: 10 },
});
