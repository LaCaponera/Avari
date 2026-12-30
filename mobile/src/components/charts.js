// Small charts drawn with plain Views: no chart library to add or audit.
import { StyleSheet, Text, View } from 'react-native';
import { cordobas, monthShort } from '../lib/money';
import { colors } from '../lib/theme';

// Revenue (light) and profit (dark) per month.
export function MonthBars({ months, height = 120 }) {
  const max = Math.max(1, ...months.map((m) => Math.max(m.revenueCordobas, Math.abs(m.profitCordobas))));
  const best = months.reduce((a, m) => (m.revenueCordobas > a.revenueCordobas ? m : a), months[0] || { revenueCordobas: 0 });
  return (
    <View accessible accessibilityLabel={`Ventas por mes. Mejor mes: ${best.month ? monthShort(best.month) : ''}, ${cordobas(best.revenueCordobas)}.`}>
      <View style={[styles.bars, { height }]}>
        {months.map((m) => (
          <View key={m.month} style={styles.col}>
            <View style={[styles.revenue, { height: (m.revenueCordobas / max) * height }]}>
              {/* A month with a loss shows a thin red mark instead of a profit bar. */}
              <View style={[styles.profit, m.profitCordobas < 0 ? [styles.loss, { height: 3 }] : { height: (m.profitCordobas / max) * height }]} />
            </View>
          </View>
        ))}
      </View>
      <View style={styles.labels}>
        {months.map((m, i) => (
          <Text key={m.month} style={styles.label}>
            {i % 2 === months.length % 2 ? monthShort(m.month) : ''}
          </Text>
        ))}
      </View>
      <View style={styles.legend}>
        <View style={[styles.dot, { backgroundColor: '#cfd9d5' }]} />
        <Text style={styles.legendText}>Ventas</Text>
        <View style={[styles.dot, { backgroundColor: colors.brand }]} />
        <Text style={styles.legendText}>Ganancia</Text>
      </View>
    </View>
  );
}

// The cash day by day (capital): one thin bar per day, scaled between the
// lowest and highest balance so small changes still show.
export function BalanceBars({ points, height = 110 }) {
  if (!points?.length) return null;
  const values = points.map((p) => p.availableCordobas);
  const hi = Math.max(...values);
  const lo = Math.min(0, ...values) < 0 ? Math.min(...values) : Math.min(...values) * 0.8;
  const span = Math.max(1, hi - lo);
  const first = points[0];
  const last = points[points.length - 1];
  return (
    <View accessible accessibilityLabel={`Caja: de ${cordobas(first.availableCordobas)} el ${dayShort(first.day)} a ${cordobas(last.availableCordobas)} hoy.`}>
      <View style={[styles.balance, { height }]}>
        {/* Few days yet: empty room on the left so one day is not one huge bar. */}
        {Array.from({ length: Math.max(0, 14 - points.length) }, (_, i) => (
          <View key={`empty-${i}`} style={styles.balanceCol} />
        ))}
        {points.map((p) => (
          <View key={p.day} style={styles.balanceCol}>
            <View style={[styles.balanceBar, p.availableCordobas < 0 && styles.loss, { height: Math.max(2, ((p.availableCordobas - lo) / span) * height) }]} />
          </View>
        ))}
      </View>
      <View style={styles.balanceLabels}>
        <Text style={styles.balanceLabel}>{dayShort(first.day)}</Text>
        <Text style={styles.balanceLabel}>hoy</Text>
      </View>
    </View>
  );
}
const dayShort = (ymd) => `${Number(ymd.slice(8, 10))} ${monthShort(ymd.slice(0, 7))}`;

// Horizontal bars for "what sells": category, size, channel, brand.
export function BarList({ groups, labels = {}, limit = 6 }) {
  const shown = groups.slice(0, limit);
  const max = Math.max(1, ...shown.map((g) => g.revenueCordobas));
  if (!shown.length) return <Text style={styles.empty}>Sin ventas en este periodo.</Text>;
  return (
    <View style={{ gap: 10 }}>
      {shown.map((g) => (
        <View key={g.key} accessible accessibilityLabel={`${labels[g.key] || g.label}: ${g.soldCount} vendidas, ${cordobas(g.revenueCordobas)}`}>
          <View style={styles.rowHead}>
            <Text style={styles.rowLabel} numberOfLines={1}>
              {labels[g.key] || g.label}
            </Text>
            <Text style={styles.rowValue}>
              {g.soldCount} · {cordobas(g.revenueCordobas)}
            </Text>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${(g.revenueCordobas / max) * 100}%` }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

export function Progress({ value, color = colors.brand }) {
  const pct = Math.max(0, Math.min(100, value || 0));
  return (
    <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}>
      <View style={[styles.fill, { width: `${pct}%`, backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  balance: { flexDirection: 'row', alignItems: 'flex-end', gap: 1 },
  balanceCol: { flex: 1, justifyContent: 'flex-end' },
  balanceBar: { backgroundColor: colors.brand, borderTopLeftRadius: 2, borderTopRightRadius: 2, opacity: 0.85 },
  balanceLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  balanceLabel: { fontSize: 11, color: colors.muted },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  col: { flex: 1, justifyContent: 'flex-end', height: '100%' },
  revenue: { backgroundColor: '#cfd9d5', borderTopLeftRadius: 4, borderTopRightRadius: 4, justifyContent: 'flex-end', minHeight: 2 },
  profit: { backgroundColor: colors.brand, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  loss: { backgroundColor: colors.danger },
  labels: { flexDirection: 'row', gap: 4, marginTop: 4 },
  label: { flex: 1, textAlign: 'center', fontSize: 11, color: colors.muted },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  dot: { width: 10, height: 10, borderRadius: 3 },
  legendText: { fontSize: 12, color: colors.muted, marginRight: 10 },
  rowHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4, gap: 8 },
  rowLabel: { flex: 1, color: colors.ink, fontSize: 14 },
  rowValue: { color: colors.muted, fontSize: 13 },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.line, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: colors.accent, borderRadius: 4 },
  empty: { color: colors.muted },
});
