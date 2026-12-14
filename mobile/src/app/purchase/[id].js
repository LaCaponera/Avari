// One bale: what it cost, what it brought in, its garments and expenses.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Alert } from '../../lib/alert';
import { Progress } from '../../components/charts';
import { QueuedTag, StateBanner } from '../../components/status';
import { Button, StatusBadge } from '../../components/ui';
import { cordobas, dayLabel, percent } from '../../lib/money';
import { colors } from '../../lib/theme';
import { EXPENSE_LABELS } from '../../viewmodels/useExpenseFormViewModel';
import { usePurchaseViewModel } from '../../viewmodels/usePurchasesViewModel';

export default function PurchaseScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const vm = usePurchaseViewModel(typeof id === 'string' ? id : '');
  const d = vm.detail;

  if (!vm.valid) {
    return (
      <View style={styles.center}>
        <Text>Esta paca no existe.</Text>
      </View>
    );
  }
  if (!d) return <StateBanner state={vm} onRetry={vm.reload} />;
  const p = d.purchase;
  const s = p.stats || {};

  function remove() {
    Alert.alert('¿Borrar esta paca?', 'Solo se puede borrar si no tiene prendas ni gastos.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: async () => {
          try {
            await vm.remove();
            router.back();
          } catch (e) {
            Alert.alert('No se pudo borrar', e.message);
          }
        },
      },
    ]);
  }

  function removeExpense(e) {
    Alert.alert('¿Borrar este gasto?', `${EXPENSE_LABELS[e.kind]} · ${cordobas(e.amountCordobas)}`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Borrar', style: 'destructive', onPress: () => vm.removeExpense(e).catch((err) => Alert.alert('No se pudo borrar', err.message)) },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: p.name }} />
      <StateBanner state={vm} onRetry={vm.reload} />

      <View style={styles.card}>
        <Text style={styles.meta}>
          {dayLabel(p.purchasedOn)}
          {p.supplier ? ` · ${p.supplier}` : ''}
          {p.pieceCount ? ` · ${p.pieceCount} piezas` : ''}
        </Text>
        <Text style={styles.big}>{s.profitCordobas >= 0 ? `Ganancia ${cordobas(s.profitCordobas)}` : `Faltan ${cordobas(-s.profitCordobas)} por recuperar`}</Text>
        <Progress value={s.recoveredPct} color={s.recoveredPct >= 100 ? colors.available : colors.accent} />
        <Text style={styles.meta}>Recuperado {percent(s.recoveredPct ?? 0)}</Text>
        <Row label="Costo de la paca" value={cordobas(p.costCordobas)} />
        <Row label="Gastos de la paca" value={cordobas(s.expensesCordobas)} />
        <Row label="Total invertido" value={cordobas(s.totalCostCordobas)} strong />
        <Row label={`Vendido (${s.soldCount} prendas)`} value={cordobas(s.revenueCordobas)} strong />
        <Row label={`Por vender (${s.leftCount}${s.unregisteredCount ? ` + ${s.unregisteredCount} sin subir` : ''})`} value={cordobas(s.leftValueCordobas)} />
        <Row label="Si se vende todo, te deja" value={cordobas(s.projectedProfitCordobas)} strong />
        {p.notes ? <Text style={styles.notes}>{p.notes}</Text> : null}
        <View style={styles.actions}>
          <Button title="Editar" variant="secondary" onPress={() => router.push({ pathname: '/purchase/new', params: { id: String(p.id) } })} style={{ flex: 1 }} />
          <Button title="+ Gasto" variant="secondary" onPress={() => router.push({ pathname: '/expense/new', params: { purchaseId: String(p.id), name: p.name } })} style={{ flex: 1 }} />
        </View>
      </View>

      <Text style={styles.h}>Prendas ({d.items.length})</Text>
      {d.items.length === 0 && <Text style={styles.meta}>Al subir una prenda, elegí esta paca en "Costo".</Text>}
      {d.items.map((i) => (
        <Pressable key={i.id} style={styles.item} onPress={() => router.push(`/item/${i.id}`)} accessibilityRole="button">
          <Image source={{ uri: i.photo.card }} style={styles.photo} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.itemTitle} numberOfLines={1}>
              {i.ref} · {i.title}
            </Text>
            <Text style={styles.meta}>
              {i.status === 'sold' ? `Vendida en ${cordobas(i.soldPriceCordobas ?? i.listPriceCordobas)}` : `Precio ${i.priceLabel}`}
              {i.costCordobas !== null ? ` · costo propio ${cordobas(i.costCordobas)}` : ''}
            </Text>
            <StatusBadge status={i.status} />
          </View>
        </Pressable>
      ))}

      <Text style={styles.h}>Gastos ({d.expenses.length})</Text>
      {d.expenses.map((e) => (
        <Pressable key={e.id} style={styles.expense} onLongPress={() => removeExpense(e)} accessibilityHint="Mantené presionado para borrar">
          <Text style={{ flex: 1 }}>
            {EXPENSE_LABELS[e.kind]} · {dayLabel(e.spentOn)}
            {e.note ? ` · ${e.note}` : ''}
          </Text>
          {e.queued && <QueuedTag />}
          <Text style={styles.strong}>{cordobas(e.amountCordobas)}</Text>
        </Pressable>
      ))}

      <Button title="Borrar paca" variant="danger" onPress={remove} loading={vm.busy} disabled={!vm.online} style={{ marginTop: 24 }} />
    </ScrollView>
  );
}

function Row({ label, value, strong }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, strong && styles.strong]}>{label}</Text>
      <Text style={[styles.rowValue, strong && styles.strong]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 12, paddingBottom: 40, gap: 8, width: '100%', maxWidth: 720, alignSelf: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 8 },
  big: { fontSize: 22, fontWeight: '700', color: colors.ink },
  meta: { color: colors.muted },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  rowLabel: { flex: 1, color: colors.ink },
  rowValue: { color: colors.ink },
  strong: { fontWeight: '700' },
  notes: { color: colors.ink, fontStyle: 'italic' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  h: { fontSize: 17, fontWeight: '700', marginTop: 14, color: colors.ink },
  item: { flexDirection: 'row', gap: 10, backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 8 },
  photo: { width: 56, aspectRatio: 4 / 5, borderRadius: 6, backgroundColor: colors.line },
  itemTitle: { fontWeight: '600', color: colors.ink },
  expense: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 12 },
});
