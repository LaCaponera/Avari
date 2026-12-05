// Garments without a known cost: tap one to fill it in.
import { Stack, useRouter } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text } from 'react-native';
import { StateBanner } from '../../components/status';
import { Empty, StatusBadge } from '../../components/ui';
import { colors } from '../../lib/theme';
import { useFinanceViewModel } from '../../viewmodels/useFinanceViewModel';

export default function MissingCostScreen() {
  const router = useRouter();
  const vm = useFinanceViewModel();
  const items = vm.report?.missingCost.items || [];
  return (
    <>
      <Stack.Screen options={{ title: 'Prendas sin costo' }} />
      <StateBanner state={vm} onRetry={vm.reload} />
      <FlatList
        data={items}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ padding: 12, gap: 8 }}
        ListHeaderComponent={<Text style={styles.hint}>Abrí cada prenda y completá su costo o su paca en "Dinero".</Text>}
        ListEmptyComponent={vm.report && <Empty text="Todas las prendas tienen costo." />}
        renderItem={({ item }) => (
          <Pressable style={styles.row} onPress={() => router.push(`/item/${item.id}`)} accessibilityRole="button">
            <Text style={styles.title} numberOfLines={1}>
              {item.ref} · {item.title}
            </Text>
            <StatusBadge status={item.status} />
          </Pressable>
        )}
      />
    </>
  );
}

const styles = StyleSheet.create({
  hint: { color: colors.muted, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.line, padding: 14 },
  title: { flex: 1, fontWeight: '600', color: colors.ink },
});
