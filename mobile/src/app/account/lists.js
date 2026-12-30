// "Mis listas": categories, garments, brands and colors the "Nueva" form
// offers. View only: logic in useListsViewModel.
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Chip } from '../../components/ui';
import { Alert } from '../../lib/alert';
import { colors, type } from '../../lib/theme';
import { LIST_TABS, useListsViewModel } from '../../viewmodels/useListsViewModel';

export default function ListsScreen() {
  const vm = useListsViewModel();
  const [tab, setTab] = useState('brand');
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(null); // { id, text }
  const meta = LIST_TABS.find((t) => t.key === tab);
  const all = vm.lists?.[tab] || [];
  const active = all.filter((o) => !o.archived);
  const hidden = all.filter((o) => o.archived);
  const max = tab === 'color' ? 30 : 40;

  async function act(fn) {
    try {
      return await fn();
    } catch (e) {
      Alert.alert('No se pudo guardar', e.message);
      return null;
    }
  }

  async function add() {
    const label = draft.replace(/\s+/g, ' ').trim();
    if (!label) return;
    if (await act(() => vm.add(tab, label))) setDraft('');
  }

  async function saveRename() {
    const label = editing.text.replace(/\s+/g, ' ').trim();
    if (!label) return;
    if (await act(() => vm.rename(tab, editing.id, label))) setEditing(null);
  }

  function hide(o) {
    Alert.alert(`¿Quitar «${o.label}»?`, 'Deja de salir en el formulario. Las prendas que ya la tienen no cambian, y podés volver a mostrarla abajo.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Quitar', style: 'destructive', onPress: () => act(() => vm.hide(tab, o.id)) },
    ]);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <ScrollView contentContainerStyle={[styles.content, { maxWidth: 720, width: '100%', alignSelf: 'center' }]} keyboardShouldPersistTaps="handled">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
          {LIST_TABS.map((t) => (
            <Chip
              key={t.key}
              label={t.title}
              selected={tab === t.key}
              onPress={() => {
                setTab(t.key);
                setEditing(null);
                setDraft('');
              }}
            />
          ))}
        </ScrollView>
        <Text style={styles.hint}>{meta.hint} Tocá la estrella para elegir la predeterminada.</Text>

        {!vm.online && <Text style={styles.offline}>Sin conexión: tus listas se pueden ver en el formulario, pero para cambiarlas necesitás señal.</Text>}
        {vm.error && (
          <Text style={styles.offline} onPress={vm.reload}>
            {vm.error} · Tocá para reintentar
          </Text>
        )}

        <View style={styles.addRow}>
          <TextInput
            style={styles.input}
            placeholder={`Nueva ${meta.one}`}
            value={draft}
            onChangeText={setDraft}
            maxLength={max}
            onSubmitEditing={add}
            returnKeyType="done"
            editable={vm.online}
          />
          <Button title="Agregar" icon="add" onPress={add} loading={vm.busy === 'add'} disabled={!vm.online || !draft.trim()} />
        </View>

        <View style={styles.card}>
          {vm.lists === null && vm.online && !vm.error && <Text style={styles.empty}>Cargando…</Text>}
          {vm.lists && !active.length && <Text style={styles.empty}>No hay nada en esta lista todavía.</Text>}
          {active.map((o, i) =>
            editing?.id === o.id ? (
              <View key={o.id} style={styles.row}>
                <TextInput style={[styles.input, { flex: 1 }]} value={editing.text} onChangeText={(text) => setEditing({ ...editing, text })} maxLength={max} autoFocus onSubmitEditing={saveRename} />
                <Pressable onPress={saveRename} hitSlop={8} accessibilityRole="button" accessibilityLabel="Guardar nombre" style={styles.icon}>
                  <Ionicons name="checkmark" size={24} color={colors.brand} />
                </Pressable>
                <Pressable onPress={() => setEditing(null)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Cancelar" style={styles.icon}>
                  <Ionicons name="close" size={24} color={colors.muted} />
                </Pressable>
              </View>
            ) : (
              <View key={o.id} style={[styles.row, vm.busy === o.id && { opacity: 0.5 }]}>
                <Pressable onPress={() => act(() => vm.makeDefault(tab, o.id, !o.isDefault))} hitSlop={8} accessibilityRole="button" accessibilityLabel={o.isDefault ? `${o.label} es la predeterminada. Tocá para quitarla` : `Hacer ${o.label} la predeterminada`} style={styles.icon}>
                  <Ionicons name={o.isDefault ? 'star' : 'star-outline'} size={22} color={o.isDefault ? colors.brand : colors.muted} />
                </Pressable>
                <Pressable style={{ flex: 1 }} onPress={() => setEditing({ id: o.id, text: o.label })} accessibilityRole="button" accessibilityHint="Renombrar">
                  <Text style={styles.label}>{o.label}</Text>
                  {o.isDefault && <Text style={styles.sub}>Predeterminada</Text>}
                </Pressable>
                <Pressable onPress={() => act(() => vm.move(tab, o.id, 'up'))} disabled={i === 0} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Subir ${o.label}`} style={styles.icon}>
                  <Ionicons name="chevron-up" size={20} color={i === 0 ? colors.line : colors.ink} />
                </Pressable>
                <Pressable onPress={() => act(() => vm.move(tab, o.id, 'down'))} disabled={i === active.length - 1} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Bajar ${o.label}`} style={styles.icon}>
                  <Ionicons name="chevron-down" size={20} color={i === active.length - 1 ? colors.line : colors.ink} />
                </Pressable>
                <Pressable onPress={() => hide(o)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Quitar ${o.label}`} style={styles.icon}>
                  <Ionicons name="trash-outline" size={20} color={colors.danger} />
                </Pressable>
              </View>
            ),
          )}
        </View>
        <Text style={styles.footnote}>Tocá un nombre para corregirlo. En marcas, prendas y colores, las prendas que ya lo usan se corrigen también.</Text>

        {hidden.length > 0 && (
          <>
            <Text style={[type.label, { marginTop: 24, marginBottom: 8 }]}>Quitadas</Text>
            <View style={styles.card}>
              {hidden.map((o) => (
                <View key={o.id} style={styles.row}>
                  <Text style={[styles.label, { flex: 1, color: colors.muted }]}>{o.label}</Text>
                  <Pressable onPress={() => act(() => vm.restore(tab, o.id))} hitSlop={6} accessibilityRole="button" style={styles.restore}>
                    <Text style={styles.restoreText}>Volver a mostrar</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 48 },
  tabs: { gap: 0, paddingBottom: 4 },
  hint: { color: colors.muted, fontSize: 14, lineHeight: 20, marginVertical: 10 },
  offline: { backgroundColor: '#efe8dc', borderRadius: 10, padding: 10, marginBottom: 12, color: colors.ink },
  addRow: { flexDirection: 'row', gap: 8, alignItems: 'center', marginBottom: 12 },
  input: { flex: 1, flexBasis: 0, minWidth: 0, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 12, fontSize: 16, color: colors.ink },
  card: { backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 54, paddingHorizontal: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line, gap: 2 },
  icon: { padding: 8 },
  label: { fontSize: 16, color: colors.ink },
  sub: { fontSize: 12, color: colors.brand, marginTop: 2 },
  empty: { color: colors.muted, textAlign: 'center', padding: 20 },
  footnote: { color: colors.muted, fontSize: 12, marginTop: 8, lineHeight: 17 },
  restore: { paddingHorizontal: 10, paddingVertical: 8 },
  restoreText: { color: colors.brand, fontWeight: '600' },
});
