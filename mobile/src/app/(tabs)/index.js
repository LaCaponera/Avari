// "Hoy": the first screen. What needs attention now (reservations to confirm,
// garments without cost), how today went, and the usual next step.
// View only: useTodayViewModel gathers the data.
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Alert } from '../../lib/alert';
import { ago, StateBanner } from '../../components/status';
import { API_URL } from '../../lib/config';
import { Button, Skeleton } from '../../components/ui';
import { cordobas } from '../../lib/money';
import { colors, fonts, type } from '../../lib/theme';
import { useTodayViewModel } from '../../viewmodels/useTodayViewModel';

const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export default function TodayScreen() {
  const router = useRouter();
  const vm = useTodayViewModel();
  const d = new Date();

  function confirmLogout() {
    const lost = vm.outbox ? `\n\nOjo: ${vm.outbox} cambio${vm.outbox === 1 ? '' : 's'} sin enviar se perderá${vm.outbox === 1 ? '' : 'n'}.` : '';
    Alert.alert('¿Cerrar sesión?', `Se borran los datos guardados en este teléfono.${lost}`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Cerrar sesión', style: 'destructive', onPress: () => vm.logout() },
    ]);
  }

  return (
    <ScrollView
      contentContainerStyle={[styles.content, { maxWidth: 720, width: '100%', alignSelf: 'center' }]}
      refreshControl={<RefreshControl refreshing={vm.refreshing} onRefresh={vm.refresh} tintColor={colors.brand} />}
    >
      <Text style={styles.date}>{`${DAYS[d.getDay()][0].toUpperCase()}${DAYS[d.getDay()].slice(1)} ${d.getDate()} de ${MONTHS[d.getMonth()]}`}</Text>
      <Text style={styles.hello}>Hoy en AVARI</Text>
      <StateBanner state={vm} onRetry={vm.reload} />

      {/* 1. Reservations: money waiting to be confirmed. */}
      <Pressable style={[styles.card, vm.pendingCount > 0 && styles.cardUrgent]} onPress={() => router.navigate('/orders')} accessibilityRole="button">
        <View style={styles.cardHead}>
          <Text style={[type.label, vm.pendingCount > 0 && { color: colors.brandInk }]}>Apartados por confirmar</Text>
          <Ionicons name="chevron-forward" size={18} color={vm.pendingCount > 0 ? colors.brandInk : colors.muted} />
        </View>
        {vm.loading ? (
          <Skeleton style={{ height: 40, width: 80 }} />
        ) : (
          <Text style={[styles.big, vm.pendingCount > 0 && { color: colors.brandInk }]}>{vm.pendingCount}</Text>
        )}
        {vm.expiringCount > 0 && (
          <Text style={styles.urgentNote}>
            {vm.expiringCount} vence{vm.expiringCount === 1 ? '' : 'n'} en menos de 6 horas
          </Text>
        )}
        {vm.pendingOrders.map((o) => (
          <View key={o.id} style={styles.orderRow}>
            {o.photo && <Image source={{ uri: o.photo.card }} style={styles.orderPhoto} />}
            <View style={{ flex: 1 }}>
              <Text style={styles.orderTitle} numberOfLines={1}>
                {o.customerName} · {o.itemRef}
              </Text>
              <Text style={styles.orderMeta}>
                {o.priceLabel} · {ago(new Date(o.createdAt).getTime())}
                {vm.expiringIds.has(o.id) ? ' · vence pronto' : ''}
              </Text>
            </View>
          </View>
        ))}
        {!vm.loading && vm.pendingCount === 0 && <Text style={styles.meta}>Nada pendiente. Los apartados de la web aparecen aquí.</Text>}
      </Pressable>

      {/* 2. Today's sales. */}
      <View style={styles.card}>
        <Text style={type.label}>Vendido hoy</Text>
        {vm.sales ? (
          <View style={styles.stats}>
            <Stat value={String(vm.sales.count)} label={vm.sales.count === 1 ? 'prenda' : 'prendas'} />
            <Stat value={cordobas(vm.sales.revenue)} label="ingresos" />
            <Stat value={vm.sales.withoutCost ? '—' : cordobas(vm.sales.profit)} label={vm.sales.withoutCost ? 'falta costo' : 'ganancia'} tone={vm.sales.profit >= 0 ? colors.available : colors.danger} />
          </View>
        ) : (
          <Skeleton style={{ height: 44, marginTop: 8 }} />
        )}
      </View>

      {/* 3. To review. */}
      <View style={styles.card}>
        <Text style={type.label}>Para revisar</Text>
        <Row icon="pricetag-outline" text={vm.missingCost === null ? 'Prendas sin costo' : `${vm.missingCost} prenda${vm.missingCost === 1 ? '' : 's'} sin costo`} warn={vm.missingCost > 0} onPress={() => router.push('/finance/missing')} />
        <Row icon="shirt-outline" text={vm.available === null ? 'Inventario' : `${vm.available} disponible${vm.available === 1 ? '' : 's'} · ${vm.reserved} apartada${vm.reserved === 1 ? '' : 's'}`} onPress={() => router.navigate('/inventory')} />
        {vm.outbox > 0 && <Row icon="cloud-upload-outline" text={`${vm.outbox} cambio${vm.outbox === 1 ? '' : 's'} sin enviar${vm.online ? '' : ' · sin conexión'}`} warn />}
      </View>

      <View style={styles.actions}>
        <Button title="Nueva prenda" icon="camera" onPress={() => router.navigate('/new')} style={{ flex: 1 }} />
        <Button title="Gasto" icon="receipt-outline" variant="secondary" onPress={() => router.push('/expense/new')} style={{ flex: 1 }} />
      </View>

      <Pressable onPress={() => router.push('/account/lists')} style={styles.logout} accessibilityRole="button">
        <Ionicons name="list-outline" size={18} color={colors.muted} />
        <Text style={styles.logoutText}>Mis listas (categorías, prendas, marcas, colores)</Text>
      </Pressable>
      <Pressable onPress={() => router.push('/account/password')} style={styles.logout} accessibilityRole="button">
        <Ionicons name="key-outline" size={18} color={colors.muted} />
        <Text style={styles.logoutText}>Cambiar contraseña</Text>
      </Pressable>
      <Pressable onPress={confirmLogout} style={styles.logout} accessibilityRole="button">
        <Ionicons name="log-out-outline" size={18} color={colors.muted} />
        <Text style={styles.logoutText}>Cerrar sesión</Text>
      </Pressable>
      <Text style={styles.server}>Servidor: {API_URL}</Text>
    </ScrollView>
  );
}

function Stat({ value, label, tone }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={[styles.statValue, tone && { color: tone }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.meta}>{label}</Text>
    </View>
  );
}

function Row({ icon, text, warn, onPress }) {
  return (
    <Pressable style={styles.row} onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined}>
      <Ionicons name={icon} size={20} color={warn ? colors.reserved : colors.ink} />
      <Text style={[styles.rowText, warn && { color: colors.reserved, fontWeight: '600' }]}>{text}</Text>
      {onPress && <Ionicons name="chevron-forward" size={18} color={colors.muted} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 40, gap: 12 },
  date: { ...type.meta },
  hello: { fontFamily: fonts.serif, fontSize: 34, lineHeight: 38, color: colors.ink, marginBottom: 4 },
  card: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 16, gap: 8 },
  cardUrgent: { backgroundColor: colors.brand, borderColor: colors.brand },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  big: { fontFamily: fonts.serif, fontSize: 48, lineHeight: 52, color: colors.ink },
  urgentNote: { color: colors.brandInk, fontWeight: '700' },
  orderRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(246,238,230,0.35)' },
  orderPhoto: { width: 36, height: 45, borderRadius: 6 },
  orderTitle: { color: colors.brandInk, fontWeight: '600', fontSize: 15 },
  orderMeta: { color: colors.brandInk, opacity: 0.8, fontSize: 13 },
  stats: { flexDirection: 'row', gap: 12, marginTop: 4 },
  statValue: { fontSize: 22, fontWeight: '700', color: colors.ink, fontVariant: ['tabular-nums'] },
  meta: { color: colors.muted, fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  rowText: { flex: 1, fontSize: 16, color: colors.ink },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  logout: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 14, marginTop: 8 },
  logoutText: { color: colors.muted, fontSize: 15, fontWeight: '600' },
  server: { color: colors.muted, fontSize: 12, textAlign: 'center' },
});
