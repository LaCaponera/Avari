// "Finanzas": how much was sold, what it cost, what is left. View only:
// useFinanceViewModel loads the report (cached for offline use).
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { BarList, MonthBars, Progress } from '../../components/charts';
import { StateBanner } from '../../components/status';
import { Button, Chip } from '../../components/ui';
import { Alert } from '../../lib/alert';
import { cordobas, dayLabel, percent } from '../../lib/money';
import { CHANNEL_LABELS, colors, fonts } from '../../lib/theme';
import { useFinanceViewModel } from '../../viewmodels/useFinanceViewModel';

function Kpi({ label, value, hint, tone }) {
  return (
    <View style={styles.kpi} accessible accessibilityLabel={`${label}: ${value}${hint ? `. ${hint}` : ''}`}>
      <Text style={styles.kpiLabel}>{label}</Text>
      <Text style={[styles.kpiValue, tone === 'good' && { color: colors.available }, tone === 'bad' && { color: colors.danger }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {hint ? <Text style={styles.kpiHint}>{hint}</Text> : null}
    </View>
  );
}

function Section({ title, action, children }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {action}
      </View>
      {children}
    </View>
  );
}

export default function FinanceScreen() {
  const router = useRouter();
  const vm = useFinanceViewModel();
  const r = vm.report;
  const { width } = useWindowDimensions();
  const wide = width >= 700; // rotation / tablet: two columns

  return (
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={vm.refreshing} onRefresh={vm.refresh} />}>
      <View style={styles.chips}>
        {vm.periods.map((p) => (
          <Chip key={p.key} label={p.label} selected={p.selected} onPress={() => vm.setPeriod(p.key)} />
        ))}
      </View>
      <StateBanner state={vm} onRetry={vm.reload} />
      {vm.waiting > 0 && <Text style={styles.waiting}>{vm.waiting} cambio(s) de dinero sin enviar todavía: el resumen se actualiza al volver la señal.</Text>}

      {r && (
        <>
          <Text style={styles.range}>
            {dayLabel(r.period.from)} – {dayLabel(r.period.to)}
          </Text>
          <View style={styles.kpis}>
            <Kpi label="Ventas" value={cordobas(r.totals.revenueCordobas)} hint={`${r.totals.soldCount} prenda${r.totals.soldCount === 1 ? '' : 's'}`} />
            <Kpi
              label="Ganancia"
              value={cordobas(r.totals.profitCordobas)}
              hint={r.totals.marginPct !== null ? `Margen ${percent(r.totals.marginPct)}` : null}
              tone={r.totals.profitCordobas >= 0 ? 'good' : 'bad'}
            />
            <Kpi label="Invertido" value={cordobas(r.totals.invested.totalCordobas)} hint="Pacas, piezas y gastos" />
            <Kpi
              label="Flujo"
              value={cordobas(r.totals.cashFlowCordobas)}
              hint="Ventas − invertido"
              tone={r.totals.cashFlowCordobas >= 0 ? 'good' : 'bad'}
            />
          </View>

          <CapitalCard c={vm.capital} onOpen={() => router.push('/capital')} />

          <View style={styles.moneyActions}>
            <Button title="+ Venta" icon="storefront-outline" variant="secondary" onPress={() => router.push('/sale/new')} style={{ flex: 1 }} />
            <Button title="+ Gasto" icon="receipt-outline" variant="secondary" onPress={() => router.push('/expense/new')} style={{ flex: 1 }} />
          </View>

          <View style={styles.breakdown}>
            {r.totals.outsideCount > 0 && (
              <Row label={`Ventas fuera de Avari (${r.totals.outsideCount})`} value={cordobas(r.totals.outsideSalesCordobas)} muted />
            )}
            <Row label="Costo de lo vendido" value={cordobas(-r.totals.costOfSalesCordobas)} />
            <Row label="Gastos generales" value={cordobas(-r.totals.generalExpensesCordobas)} />
            <Row label="Descuentos y regateos" value={cordobas(r.totals.discountsCordobas)} muted />
            <Row label="Venta promedio" value={cordobas(r.totals.averageSaleCordobas)} muted />
            <Row label="Días promedio en venderse" value={r.totals.averageDaysToSell ?? '—'} muted />
          </View>

          {r.missingCost.count > 0 && (
            <Pressable style={styles.warning} onPress={() => router.push('/finance/missing')} accessibilityRole="button">
              <Text style={styles.warningTitle}>
                {r.missingCost.count} prenda{r.missingCost.count === 1 ? '' : 's'} sin costo
              </Text>
              <Text style={styles.warningText}>Sin su costo, la ganancia sale más alta de lo real. Tocá para completarlas.</Text>
            </Pressable>
          )}

          {vm.traffic && <WebsiteCard t={vm.traffic} />}

          <View style={wide && styles.columns}>
            <View style={wide && styles.column}>
              <Section title="Últimos 12 meses">
                <MonthBars months={r.months} />
              </Section>

              {vm.outsideSales.length > 0 && (
                <Section title="Ventas fuera de Avari">
                  {vm.outsideSales.map((o) => (
                    <View key={o.id} style={styles.outside}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.outsideName} numberOfLines={2}>
                          {o.description}
                        </Text>
                        <Text style={styles.muted}>
                          {dayLabel(o.soldOn)} · {cordobas(o.amountCordobas)}
                          {o.costCordobas !== null ? ` − costo ${cordobas(o.costCordobas)}` : ''}
                        </Text>
                      </View>
                      <Text style={[styles.outsideGross, { color: o.grossProfitCordobas >= 0 ? colors.available : colors.danger }]}>{cordobas(o.grossProfitCordobas)}</Text>
                      <Pressable
                        onPress={() =>
                          Alert.alert('¿Borrar esta venta?', o.description, [
                            { text: 'Cancelar', style: 'cancel' },
                            { text: 'Borrar', style: 'destructive', onPress: () => vm.deleteOutsideSale(o.id).catch((e) => Alert.alert('No se pudo borrar', e.message)) },
                          ])
                        }
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={`Borrar ${o.description}`}
                        style={{ padding: 6 }}
                      >
                        <Ionicons name="trash-outline" size={18} color={colors.muted} />
                      </Pressable>
                    </View>
                  ))}
                </Section>
              )}

              <Section
                title="Pacas"
                action={<Button title="+ Paca" variant="secondary" onPress={() => router.push('/purchase/new')} style={styles.smallBtn} />}
              >
                {r.bales.length === 0 && <Text style={styles.muted}>Registrá una paca para ver cuánto recuperaste y cuánto te deja.</Text>}
                {r.bales.map((b) => (
                  <Pressable key={b.id} style={styles.bale} onPress={() => router.push(`/purchase/${b.id}`)} accessibilityRole="button">
                    <View style={styles.baleHead}>
                      <Text style={styles.baleName} numberOfLines={1}>
                        {b.name}
                      </Text>
                      <Text style={[styles.baleProfit, { color: b.profitCordobas >= 0 ? colors.available : colors.ink }]}>
                        {b.profitCordobas >= 0 ? `+${cordobas(b.profitCordobas)}` : `Faltan ${cordobas(-b.profitCordobas)}`}
                      </Text>
                    </View>
                    <Progress value={b.recoveredPct} color={b.recoveredPct >= 100 ? colors.available : colors.accent} />
                    <Text style={styles.muted}>
                      Recuperado {percent(b.recoveredPct ?? 0)} de {cordobas(b.totalCostCordobas)} · {b.soldCount} vendidas, {b.leftCount + b.unregisteredCount} por vender
                    </Text>
                  </Pressable>
                ))}
              </Section>

              <Section
                title="Inventario sin vender"
                action={<Button title="+ Gasto" variant="secondary" onPress={() => router.push('/expense/new')} style={styles.smallBtn} />}
              >
                <Row label={`${r.inventory.unsoldCount} prendas a precio de venta`} value={cordobas(r.inventory.valueCordobas)} />
                <Row label="Lo que costaron" value={cordobas(r.inventory.costCordobas)} muted />
                <Row label="Ganancia si se vende todo" value={cordobas(r.inventory.potentialProfitCordobas)} />
              </Section>
            </View>

            <View style={wide && styles.column}>
              <Section title="Qué se vende: categoría">
                <BarList groups={r.byCategory} />
              </Section>
              <Section title="Por talla">
                <BarList groups={r.bySize} />
              </Section>
              <Section title="Por canal">
                <BarList groups={r.byChannel} labels={CHANNEL_LABELS} />
              </Section>
              <Section title="Marcas">
                <BarList groups={r.byBrand} />
              </Section>
            </View>
          </View>
        </>
      )}
    </ScrollView>
  );
}

// "Capital": the store's cash at a glance; the full screen has the moves.
function CapitalCard({ c, onOpen }) {
  if (!c) return null;
  return (
    <Pressable style={styles.capital} onPress={onOpen} accessibilityRole="button" accessibilityHint="Abre tu capital">
      <View style={{ flex: 1 }}>
        <Text style={styles.capitalLabel}>Capital</Text>
        {c.started ? (
          <>
            <Text style={styles.capitalValue}>{cordobas(c.availableCordobas)}</Text>
            <Text style={styles.capitalHint}>
              Disponible · ahorrado {cordobas(c.savedCordobas)} · este mes {c.month.netCordobas >= 0 ? '+' : ''}
              {cordobas(c.month.netCordobas)}
            </Text>
          </>
        ) : (
          <Text style={styles.capitalHint}>Decí con cuánta plata arrancás y mirá cómo sube con las ventas y baja con lo que invertís.</Text>
        )}
      </View>
      <Ionicons name="chevron-forward" size={22} color={colors.brandInk} />
    </Pressable>
  );
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// "Sitio web": is the website bringing people, do they write or reserve, and do
// reservations turn into sales? Counted without cookies; robots are left out.
function WebsiteCard({ t }) {
  const r = t.reservations;
  return (
    <Section title="Sitio web">
      <View style={styles.kpis}>
        <Kpi label="Visitas" value={String(t.visits)} hint={plural(t.pageViews, 'página vista', 'páginas vistas')} />
        <Kpi label="WhatsApp" value={String(t.whatsapp)} hint={t.rates.whatsappPerVisitPct !== null ? `${percent(t.rates.whatsappPerVisitPct)} de las visitas` : 'Consultas'} />
        <Kpi label="Apartados" value={String(r.created)} hint={t.rates.reservationsPerVisitPct !== null ? `${percent(t.rates.reservationsPerVisitPct)} de las visitas` : 'Desde la web'} />
      </View>
      <View style={{ gap: 8 }}>
        <Row label="Pagados y confirmados" value={r.created ? `${r.confirmed} · ${percent(t.rates.confirmedPct)}` : '—'} />
        <Row label="Vencieron sin pagar" value={r.created ? `${r.expired} · ${percent(t.rates.expiredPct)}` : '—'} />
        <Row label="Liberados por vos" value={String(r.released)} muted />
        <Row label="Esperando pago" value={String(r.pending)} muted />
        <Row label="Tocaron Instagram" value={String(t.instagram)} muted />
      </View>
      {t.topItems.length > 0 && (
        <View style={{ gap: 6 }}>
          <Text style={styles.kpiLabel}>Lo más visto</Text>
          {t.topItems.map((i) => (
            <Row key={i.ref} label={`${i.ref} · ${i.title}${i.status === 'sold' ? ' (vendida)' : ''}`} value={`${plural(i.views, 'vista', 'vistas')}${i.whatsapp ? ` · ${i.whatsapp} WA` : ''}`} />
          ))}
        </View>
      )}
      <Text style={styles.muted}>Sin cookies: se cuenta cuánta gente entra y qué toca, nunca quién es. No incluye robots ni tus pantallas de dueño.</Text>
    </Section>
  );
}

function Row({ label, value, muted }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, muted && styles.muted]}>{label}</Text>
      <Text style={[styles.rowValue, muted && styles.muted]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  capital: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.brand, borderRadius: 16, padding: 16, marginTop: 14 },
  capitalLabel: { color: colors.brandInk, opacity: 0.8, fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  capitalValue: { color: colors.brandInk, fontSize: 28, fontWeight: '700', marginTop: 2 },
  capitalHint: { color: colors.brandInk, opacity: 0.85, fontSize: 13, marginTop: 2, lineHeight: 18 },
  moneyActions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  outside: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  outsideName: { color: colors.ink, fontSize: 15 },
  outsideGross: { fontWeight: '700' },
  content: { padding: 12, paddingBottom: 40, width: '100%', maxWidth: 1100, alignSelf: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  waiting: { color: colors.reserved, fontWeight: '600', marginTop: 8 },
  range: { color: colors.muted, marginTop: 8, marginBottom: 8 },
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpi: { flexGrow: 1, flexBasis: '45%', backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.line, padding: 14 },
  kpiLabel: { color: colors.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  kpiValue: { fontSize: 26, fontWeight: '700', color: colors.ink, marginTop: 4 },
  kpiHint: { color: colors.muted, fontSize: 13, marginTop: 2 },
  breakdown: { backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.line, padding: 14, marginTop: 10, gap: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  rowLabel: { color: colors.ink, flex: 1 },
  rowValue: { color: colors.ink, fontWeight: '600' },
  muted: { color: colors.muted },
  warning: { backgroundColor: '#fff4e5', borderColor: colors.reserved, borderWidth: 1, borderRadius: 14, padding: 14, marginTop: 10 },
  warningTitle: { fontWeight: '700', color: colors.reserved, fontSize: 15 },
  warningText: { color: colors.ink, marginTop: 2 },
  columns: { flexDirection: 'row', gap: 12 },
  column: { flex: 1 },
  section: { backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.line, padding: 14, marginTop: 12, gap: 10 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontFamily: fonts.serif, fontSize: 21, color: colors.ink },
  smallBtn: { minHeight: 38, paddingHorizontal: 12 },
  bale: { gap: 6, paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.line },
  baleHead: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  baleName: { flex: 1, fontWeight: '600', fontSize: 15, color: colors.ink },
  baleProfit: { fontWeight: '700' },
});
