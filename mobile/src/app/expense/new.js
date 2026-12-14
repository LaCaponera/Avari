// New expense (transport, washing, shipping…), optionally of a bale.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Alert } from '../../lib/alert';
import { Button, Chip } from '../../components/ui';
import { colors } from '../../lib/theme';
import { EXPENSE_KINDS, useExpenseFormViewModel } from '../../viewmodels/useExpenseFormViewModel';
import { usePurchasesViewModel } from '../../viewmodels/usePurchasesViewModel';

export default function ExpenseFormScreen() {
  const { purchaseId } = useLocalSearchParams();
  const router = useRouter();
  const fixed = typeof purchaseId === 'string' && /^[1-9]\d{0,11}$/.test(purchaseId) ? purchaseId : null;
  const vm = useExpenseFormViewModel(fixed);
  const { purchases } = usePurchasesViewModel();
  const err = (k) => vm.missing.includes(k) && styles.missing;

  async function save() {
    try {
      const r = await vm.save();
      if (!r) return;
      if (r.queued) Alert.alert('Guardado sin conexión', 'El gasto se registra solo cuando vuelva la señal.');
      router.back();
    } catch (e) {
      Alert.alert('No se pudo guardar', e.message);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: 'Nuevo gasto' }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>Tipo</Text>
        <View style={[styles.chips, err('kind')]}>
          {EXPENSE_KINDS.map((k) => (
            <Chip key={k.key} label={k.label} selected={vm.form.kind === k.key} onPress={() => vm.set('kind')(k.key)} />
          ))}
        </View>
        <Text style={styles.label}>Monto (C$)</Text>
        <TextInput style={[styles.input, styles.big, err('amount')]} placeholder="250" keyboardType="number-pad" value={vm.form.amount} onChangeText={vm.set('amount')} maxLength={7} autoFocus />
        <Text style={styles.label}>¿De una paca?</Text>
        <View style={styles.chips}>
          <Chip label="General" selected={!vm.form.purchaseId} onPress={() => vm.set('purchaseId')(null)} />
          {(purchases || []).slice(0, 8).map((p) => (
            <Chip key={p.id} label={p.name} selected={vm.form.purchaseId === p.id} onPress={() => vm.set('purchaseId')(p.id)} />
          ))}
        </View>
        <Text style={styles.hint}>
          {vm.form.purchaseId ? 'Se suma al costo de esa paca.' : 'Un gasto general se resta de la ganancia del mes en que lo pagaste.'}
        </Text>
        <Text style={styles.label}>Nota (opcional)</Text>
        <TextInput style={styles.input} placeholder="Ej.: taxi con la paca" value={vm.form.note} onChangeText={vm.set('note')} maxLength={200} />
        {vm.missing.length > 0 && <Text style={styles.error}>Elegí el tipo y escribí el monto.</Text>}
        <Button title="Guardar gasto" onPress={save} loading={vm.busy} style={{ marginTop: 16 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 40, width: '100%', maxWidth: 560, alignSelf: 'center' },
  label: { fontWeight: '600', color: colors.ink, marginTop: 14, marginBottom: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: 12, borderWidth: 2, borderColor: 'transparent' },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 12, fontSize: 16 },
  big: { fontSize: 22, fontWeight: '600' },
  missing: { borderColor: colors.danger, borderWidth: 2 },
  hint: { color: colors.muted, fontSize: 13, marginTop: 4 },
  error: { color: colors.danger, marginTop: 12 },
});
