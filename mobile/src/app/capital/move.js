// One capital move: start, money in/out, to/from savings, or "I counted the cash".
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { DayField } from '../../components/DayField';
import { Button } from '../../components/ui';
import { Alert } from '../../lib/alert';
import { colors } from '../../lib/theme';
import { MOVE_KINDS, useCapitalMoveViewModel } from '../../viewmodels/useCapitalViewModel';

const HELP = {
  start: 'Contá la plata que tenés para el negocio (efectivo y lo que tengas en el banco para comprar mercadería). Desde hoy, las ventas, pacas, costos de prendas y gastos que anotes la mueven solos.',
  in: 'Plata que metés al negocio de tu bolsa (o un préstamo).',
  out: 'Plata que sacás del negocio para vos. No es un gasto del negocio: no baja la ganancia, solo la caja.',
  save: 'Pasa de la caja al ahorro. El total no cambia.',
  unsave: 'Vuelve del ahorro a la caja para usarla.',
  count: 'Si lo que tenés en la mano no coincide con lo que dice la app (un gasto que no anotaste, un vuelto), escribí cuánto hay y se ajusta la diferencia.',
};

export default function CapitalMoveScreen() {
  const { kind: raw } = useLocalSearchParams();
  const kind = MOVE_KINDS[raw] ? raw : 'in';
  const meta = MOVE_KINDS[kind];
  const router = useRouter();
  const vm = useCapitalMoveViewModel(kind);
  const err = (k) => vm.missing.includes(k) && styles.missing;

  async function save() {
    try {
      const r = await vm.save();
      if (!r) return;
      if (r.queued) Alert.alert('Guardado sin conexión', 'Se registra solo cuando vuelva la señal.');
      router.back();
    } catch (e) {
      Alert.alert('No se pudo guardar', e.message);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: meta.title }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.intro}>{HELP[kind]}</Text>
        <Text style={styles.label}>{meta.amountLabel}</Text>
        <TextInput style={[styles.input, styles.big, err('amount')]} placeholder="0" keyboardType="number-pad" value={vm.form.amount} onChangeText={vm.set('amount')} maxLength={9} autoFocus />
        {kind === 'start' && (
          <>
            <Text style={styles.label}>¿Y ahorrado aparte? (C$, opcional)</Text>
            <TextInput style={[styles.input, styles.big]} placeholder="0" keyboardType="number-pad" value={vm.form.saved} onChangeText={vm.set('saved')} maxLength={9} />
          </>
        )}
        {kind !== 'count' && kind !== 'start' && (
          <>
            <Text style={styles.label}>¿Cuándo?</Text>
            <View style={[styles.box, err('movedOn')]}>
              <DayField value={vm.form.movedOn} onChange={vm.set('movedOn')} />
            </View>
          </>
        )}
        {kind !== 'start' && (
          <>
            <Text style={styles.label}>Nota (opcional)</Text>
            <TextInput style={styles.input} placeholder="Ej.: para el bus, de mi salario" value={vm.form.note} onChangeText={vm.set('note')} maxLength={200} />
          </>
        )}
        {vm.missing.length > 0 && <Text style={styles.error}>Escribí el monto.</Text>}
        <Button title={meta.button} onPress={save} loading={vm.busy} style={{ marginTop: 18 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 40, width: '100%', maxWidth: 560, alignSelf: 'center' },
  intro: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  label: { fontWeight: '600', color: colors.ink, marginTop: 16, marginBottom: 6 },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 12, fontSize: 16 },
  big: { fontSize: 24, fontWeight: '600' },
  box: { borderRadius: 12, borderWidth: 2, borderColor: 'transparent' },
  missing: { borderColor: colors.danger, borderWidth: 2 },
  error: { color: colors.danger, marginTop: 12 },
});
