// A long list to scroll and search (brands, colors, garments, categories),
// with "＋ Agregar «…»" when what he types is not there yet. What he adds
// joins his list for good (see useNewItemViewModel.addOption).
import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, type } from '../lib/theme';
import { SafeScreen } from './SafeScreen';

const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// options: [{ id, label, isDefault }]; value: the label (or category key) chosen.
export function OptionPicker({ visible, title, options, value, valueKey = 'label', maxLength = 40, allowNone = false, noneLabel = 'Ninguna', onPick, onAdd, onClose }) {
  const [query, setQuery] = useState('');
  const shown = useMemo(() => {
    const q = fold(query);
    const list = q ? options.filter((o) => fold(o.label).includes(q)) : options;
    // The default first, then his order.
    return [...list].sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
  }, [options, query]);
  const typed = query.replace(/\s+/g, ' ').trim();
  const exists = options.some((o) => fold(o.label) === fold(typed));

  function close() {
    setQuery('');
    onClose();
  }
  function pick(o) {
    setQuery('');
    onPick(o);
  }
  async function add() {
    const label = typed.slice(0, maxLength);
    setQuery('');
    await onAdd(label);
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={close} statusBarTranslucent>
      <SafeScreen style={styles.screen}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={styles.head}>
            <Pressable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel="Cerrar">
              <Ionicons name="close" size={28} color={colors.ink} />
            </Pressable>
            <Text style={styles.title}>{title}</Text>
            <View style={{ width: 28 }} />
          </View>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={18} color={colors.muted} />
            <TextInput
              style={styles.search}
              placeholder={onAdd ? 'Buscar o escribir una nueva' : 'Buscar'}
              value={query}
              onChangeText={setQuery}
              maxLength={maxLength}
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={() => (shown.length === 1 && !typed ? pick(shown[0]) : typed && !exists && onAdd ? add() : null)}
            />
          </View>
          <FlatList
            data={shown}
            keyExtractor={(o) => String(o.id)}
            keyboardShouldPersistTaps="handled"
            ListHeaderComponent={
              <>
                {typed && !exists && onAdd ? (
                  <Pressable style={[styles.row, styles.addRow]} onPress={add} accessibilityRole="button">
                    <Ionicons name="add-circle" size={22} color={colors.brand} />
                    <Text style={styles.addText}>Agregar «{typed}» a tu lista</Text>
                  </Pressable>
                ) : null}
                {allowNone && !typed ? (
                  <Pressable style={styles.row} onPress={() => pick(null)} accessibilityRole="button">
                    <Text style={[styles.label, { color: colors.muted }]}>{noneLabel}</Text>
                    {!value && <Ionicons name="checkmark" size={22} color={colors.brand} />}
                  </Pressable>
                ) : null}
              </>
            }
            renderItem={({ item: o }) => {
              const selected = value && (valueKey === 'id' ? String(o.id) === String(value) : fold(o.label) === fold(value));
              return (
                <Pressable style={styles.row} onPress={() => pick(o)} accessibilityRole="button" accessibilityState={{ selected }}>
                  <Text style={[styles.label, selected && styles.selected]}>{o.label}</Text>
                  {o.isDefault && <Ionicons name="star" size={16} color={colors.accent || colors.brand} style={{ marginRight: 8 }} />}
                  {selected && <Ionicons name="checkmark" size={22} color={colors.brand} />}
                </Pressable>
              );
            }}
            ListEmptyComponent={!typed ? <Text style={styles.empty}>Todavía no hay nada en esta lista.</Text> : null}
          />
          <Text style={styles.foot}>Ordená, renombrá o elegí la predeterminada en Hoy › Mis listas.</Text>
        </KeyboardAvoidingView>
      </SafeScreen>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10 },
  title: { ...type.title },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginBottom: 8, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  search: { flex: 1, minWidth: 0, paddingVertical: 12, fontSize: 16, color: colors.ink, outlineStyle: 'none' },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  addRow: { gap: 10 },
  addText: { color: colors.brand, fontWeight: '600', fontSize: 16 },
  label: { flex: 1, fontSize: 17, color: colors.ink },
  selected: { fontWeight: '700' },
  empty: { color: colors.muted, textAlign: 'center', padding: 24 },
  foot: { color: colors.muted, fontSize: 12, textAlign: 'center', padding: 10 },
});
