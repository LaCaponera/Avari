// "Capital": how much money the store has, how it moved, and the moves made
// by hand. View only: logic in useCapitalViewModel.
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BalanceBars } from '../../components/charts';
import { StateBanner } from '../../components/status';
import { Button } from '../../components/ui';
import { Alert } from '../../lib/alert';
import { cordobas, dayLabel } from '../../lib/money';
import { colors, fonts } from '../../lib/theme';
import { MOVE_KINDS, useCapitalViewModel } from '../../viewmodels/useCapitalViewModel';

const ICONS = { sale: 'pricetag', outside: 'storefront', piece: 'shirt', bale: 'cube', expense: 'receipt', in: 'add-circle', out: 'remove-circle', save: 'lock-closed', unsave: 'lock-open', adjust: 'calculator' };

export default function CapitalScreen() {
  const router = useRouter();
  const vm = useCapitalViewModel();
  const c = vm.capital;
  const go = (kind) => router.push({ pathname: '/capital/move', params: { kind } });

  function undo(m) {
    Alert.alert('¿Deshacer este movimiento?', `${m.label} · ${cordobas(m.amountCordobas || m.savedChangeCordobas)}`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Deshacer',
        style: 'destructive',
        onPress: () => vm.undo(m.moveId).catch((e) => Alert.alert('No se pudo deshacer', e.message)),
      },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={false} onRefresh={vm.reload} />}>
      <StateBanner state={vm} onRetry={vm.reload} />
      {vm.waiting > 0 && <Text style={styles.waiting}>{vm.waiting} cambio(s) de dinero sin enviar todavía: el capital se actualiza al volver la señal.</Text>}

      {c && !c.started && (
        <View style={styles.card}>
          <Ionicons name="wallet-outline" size={34} color={colors.brand} />
          <Text style={styles.title}>¿Con cuánto arrancás?</Text>
          <Text style={styles.text}>
            Decí una vez cuánta plata tenés hoy para el negocio. Desde ahí, cada venta la sube y cada paca, costo de prenda y gasto que anotes la baja, solo. También podés anotar
            cuando ponés o sacás plata y lo que guardás de ahorro.
          </Text>
          <Button title="Empezar" icon="flag-outline" onPress={() => go('start')} />
        </View>
      )}

      {c?.started && (
        <>
          <View style={styles.hero}>
            <Text style={styles.heroLabel}>Disponible</Text>
            <Text style={[styles.heroValue, c.availableCordobas < 0 && { color: colors.danger }]} adjustsFontSizeToFit numberOfLines={1}>
              {cordobas(c.availableCordobas)}
            </Text>
            <View style={styles.heroRow}>
              <View>
                <Text style={styles.small}>Ahorrado</Text>
                <Text style={styles.smallValue}>{cordobas(c.savedCordobas)}</Text>
              </View>
              <View>
                <Text style={styles.small}>Total</Text>
                <Text style={styles.smallValue}>{cordobas(c.totalCordobas)}</Text>
              </View>
              <View>
                <Text style={styles.small}>Este mes</Text>
                <Text style={styles.smallValue}>
                  {c.month.netCordobas >= 0 ? '+' : ''}
                  {cordobas(c.month.netCordobas)}
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.section}>
            <BalanceBars points={c.series} />
            <Text style={styles.note}>
              Este mes entró {cordobas(c.month.inCordobas)} y salió {cordobas(c.month.outCordobas)}. Arrancaste el {dayLabel(c.start.day)} con {cordobas(c.start.amountCordobas)}.
            </Text>
          </View>

          <View style={styles.grid}>
            {['in', 'out', 'save', 'unsave', 'count'].map((k) => (
              <Pressable key={k} style={styles.action} onPress={() => go(k)} accessibilityRole="button">
                <Ionicons name={MOVE_KINDS[k].icon} size={22} color={colors.brand} />
                <Text style={styles.actionText}>{MOVE_KINDS[k].title}</Text>
              </Pressable>
            ))}
            <Pressable style={styles.action} onPress={() => router.push('/sale/new')} accessibilityRole="button">
              <Ionicons name="storefront-outline" size={22} color={colors.brand} />
              <Text style={styles.actionText}>Venta fuera de Avari</Text>
            </Pressable>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Movimientos</Text>
            {!c.movements.length && <Text style={styles.note}>Todavía no hubo movimientos desde que empezaste.</Text>}
            {c.movements.map((m, i) => {
              const amount = m.amountCordobas || -m.savedChangeCordobas;
              return (
                <View key={`${m.day}-${i}`} style={styles.move}>
                  <Ionicons name={`${ICONS[m.kind] || 'ellipse'}-outline`} size={18} color={colors.muted} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.moveLabel} numberOfLines={2}>
                      {m.label}
                    </Text>
                    <Text style={styles.moveDay}>
                      {dayLabel(m.day)} · queda {cordobas(m.balanceCordobas)}
                    </Text>
                  </View>
                  <Text style={[styles.moveAmount, { color: amount >= 0 ? colors.available : colors.ink }]}>
                    {amount > 0 ? '+' : ''}
                    {cordobas(amount)}
                  </Text>
                  {m.moveId && (
                    <Pressable onPress={() => undo(m)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Deshacer ${m.label}`} style={{ padding: 4 }}>
                      <Ionicons name="arrow-undo-outline" size={18} color={colors.muted} />
                    </Pressable>
                  )}
                </View>
              );
            })}
          </View>

          <Pressable onPress={() => go('start')} style={styles.restart} accessibilityRole="button">
            <Text style={styles.restartText}>Empezar de nuevo con otro monto</Text>
          </Pressable>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 48, width: '100%', maxWidth: 720, alignSelf: 'center' },
  waiting: { color: colors.muted, marginBottom: 8 },
  card: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 20, gap: 12, alignItems: 'flex-start' },
  title: { fontFamily: fonts?.serif, fontSize: 24, color: colors.ink },
  text: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  hero: { backgroundColor: colors.brand, borderRadius: 18, padding: 20 },
  heroLabel: { color: colors.brandInk, opacity: 0.8, fontSize: 14, fontWeight: '600' },
  heroValue: { color: colors.brandInk, fontSize: 40, fontWeight: '700', marginVertical: 4 },
  heroRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  small: { color: colors.brandInk, opacity: 0.75, fontSize: 12 },
  smallValue: { color: colors.brandInk, fontSize: 16, fontWeight: '700' },
  section: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 16, marginTop: 14 },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: colors.ink, marginBottom: 8 },
  note: { color: colors.muted, fontSize: 13, marginTop: 8, lineHeight: 18 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  action: { flexBasis: '31%', flexGrow: 1, backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.line, padding: 12, gap: 6, minHeight: 78 },
  actionText: { color: colors.ink, fontWeight: '600', fontSize: 13 },
  move: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  moveLabel: { color: colors.ink, fontSize: 15 },
  moveDay: { color: colors.muted, fontSize: 12, marginTop: 2 },
  moveAmount: { fontWeight: '700', fontSize: 15 },
  restart: { alignSelf: 'center', padding: 14, marginTop: 8 },
  restartText: { color: colors.muted, textDecorationLine: 'underline' },
});
