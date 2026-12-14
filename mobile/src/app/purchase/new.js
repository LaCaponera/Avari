// New bale, or edit one (param id). Works offline: it is queued and sent later.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { Alert } from '../../lib/alert';
import { Button } from '../../components/ui';
import { colors } from '../../lib/theme';
import { usePurchaseFormViewModel, usePurchaseViewModel } from '../../viewmodels/usePurchasesViewModel';

export default function PurchaseFormScreen() {
  const { id } = useLocalSearchParams();
  const editing = typeof id === 'string' && /^[1-9]\d{0,11}$/.test(id);
  const current = usePurchaseViewModel(editing ? id : '');
  if (editing && !current.detail) return null; // the form needs the current values first
  return <Form existing={editing ? current.detail.purchase : null} />;
}

function Form({ existing }) {
  const router = useRouter();
  const vm = usePurchaseFormViewModel(existing);
  const err = (k) => vm.missing.includes(k) && styles.missing;

  async function save() {
    try {
      const r = await vm.save();
      if (!r) return;
      if (r.queued) Alert.alert('Guardado sin conexión', 'La paca se registra sola cuando vuelva la señal.');
      router.back();
    } catch (e) {
      Alert.alert('No se pudo guardar', e.message);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: existing ? 'Editar paca' : 'Nueva paca' }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>Nombre</Text>
        <TextInput style={[styles.input, err('name')]} placeholder="Ej.: Paca americana 12 dic" value={vm.form.name} onChangeText={vm.set('name')} maxLength={60} />
        <Text style={styles.label}>Cuánto costó (C$)</Text>
        <TextInput style={[styles.input, styles.big, err('costCordobas')]} placeholder="3500" keyboardType="number-pad" value={vm.form.costCordobas} onChangeText={vm.set('costCordobas')} maxLength={8} />
        <Text style={styles.label}>Cuántas piezas trae (opcional)</Text>
        <TextInput style={styles.input} placeholder="60" keyboardType="number-pad" value={vm.form.pieceCount} onChangeText={vm.set('pieceCount')} maxLength={4} />
        <Text style={styles.hint}>Sirve para repartir bien el costo mientras todavía no subiste todas las prendas.</Text>
        <Text style={styles.label}>Proveedor (opcional)</Text>
        <TextInput style={styles.input} placeholder="Ej.: Mercado Oriental" value={vm.form.supplier} onChangeText={vm.set('supplier')} maxLength={60} />
        <Text style={styles.label}>Notas (opcional)</Text>
        <TextInput style={[styles.input, { minHeight: 70 }]} multiline value={vm.form.notes} onChangeText={vm.set('notes')} maxLength={300} />
        <Text style={styles.hint}>El transporte, lavado y otros gastos de esta paca se agregan desde la paca con "+ Gasto".</Text>
        {vm.missing.length > 0 && <Text style={styles.error}>Completá lo marcado en rojo.</Text>}
        <Button title={existing ? 'Guardar cambios' : 'Guardar paca'} onPress={save} loading={vm.busy} style={{ marginTop: 12 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 40, width: '100%', maxWidth: 560, alignSelf: 'center' },
  label: { fontWeight: '600', color: colors.ink, marginTop: 14, marginBottom: 6 },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 12, fontSize: 16 },
  big: { fontSize: 22, fontWeight: '600' },
  missing: { borderColor: colors.danger, borderWidth: 2 },
  hint: { color: colors.muted, fontSize: 13, marginTop: 6 },
  error: { color: colors.danger, marginTop: 12 },
});
