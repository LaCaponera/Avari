// New sale outside Avari (or a past period summed up). View only: logic in
// useOutsideSaleFormViewModel.
import { useRouter } from 'expo-router';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { DayField } from '../../components/DayField';
import { Button } from '../../components/ui';
import { Alert } from '../../lib/alert';
import { cordobas } from '../../lib/money';
import { colors } from '../../lib/theme';
import { useOutsideSaleFormViewModel } from '../../viewmodels/useOutsideSaleFormViewModel';

export default function OutsideSaleScreen() {
  const router = useRouter();
  const vm = useOutsideSaleFormViewModel();
  const err = (k) => vm.missing.includes(k) && styles.missing;

  async function save() {
    try {
      const r = await vm.save();
      if (!r) return;
      if (r.queued) Alert.alert('Guardada sin conexión', 'La venta se registra sola cuando vuelva la señal.');
      router.back();
    } catch (e) {
      Alert.alert('No se pudo guardar', e.message);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.intro}>Para lo que vendiste fuera de la página y la app, o para anotar ventas pasadas de una vez (por ejemplo, todo lo de un mes).</Text>

        <Text style={styles.label}>¿Qué vendiste?</Text>
        <TextInput style={[styles.input, err('description')]} placeholder="Ej.: camisas de diciembre, 3 pantalones en el mercado" value={vm.form.description} onChangeText={vm.set('description')} maxLength={120} />

        <Text style={styles.label}>¿Cuánto te pagaron? (C$)</Text>
        <TextInput style={[styles.input, styles.big, err('amount')]} placeholder="8000" keyboardType="number-pad" value={vm.form.amount} onChangeText={vm.set('amount')} maxLength={8} />

        <Text style={styles.label}>¿Cuánto te había costado? (C$, opcional)</Text>
        <TextInput style={[styles.input, styles.big]} placeholder="5000" keyboardType="number-pad" value={vm.form.cost} onChangeText={vm.set('cost')} maxLength={8} />
        <Text style={styles.hint}>Si esa mercadería ya la anotaste como paca o como costo de una prenda, dejalo vacío para no contarlo dos veces.</Text>

        {vm.gross !== null && (
          <View style={styles.result}>
            <Text style={styles.resultLabel}>Utilidad bruta</Text>
            <Text style={[styles.resultValue, { color: vm.gross >= 0 ? colors.available : colors.danger }]}>{cordobas(vm.gross)}</Text>
            <Text style={styles.resultHint}>Lo que te queda para reinvertir, antes de gastos.</Text>
          </View>
        )}

        <Text style={styles.label}>¿Cuándo?</Text>
        <View style={[styles.box, err('soldOn')]}>
          <DayField value={vm.form.soldOn} onChange={vm.set('soldOn')} />
        </View>
        <Text style={styles.hint}>Cuenta en Finanzas en el mes de esa fecha.</Text>

        {vm.missing.length > 0 && <Text style={styles.error}>Completá lo marcado en rojo.</Text>}
        <Button title="Guardar venta" onPress={save} loading={vm.busy} style={{ marginTop: 16 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 40, width: '100%', maxWidth: 560, alignSelf: 'center' },
  intro: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  label: { fontWeight: '600', color: colors.ink, marginTop: 16, marginBottom: 6 },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 12, fontSize: 16 },
  big: { fontSize: 22, fontWeight: '600' },
  box: { borderRadius: 12, borderWidth: 2, borderColor: 'transparent' },
  missing: { borderColor: colors.danger, borderWidth: 2 },
  hint: { color: colors.muted, fontSize: 13, marginTop: 4, lineHeight: 18 },
  result: { marginTop: 14, padding: 14, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  resultLabel: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  resultValue: { fontSize: 26, fontWeight: '700', marginTop: 2 },
  resultHint: { color: colors.muted, fontSize: 12, marginTop: 2 },
  error: { color: colors.danger, marginTop: 12 },
});
