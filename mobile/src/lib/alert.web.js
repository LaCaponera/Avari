// Web version of alert.js: same Alert.alert(title, message, buttons) API,
// drawn as an in-app dialog (AlertHost, mounted once in app/_layout.js).
// Handles the three shapes the app uses: a notice (one button), a yes/no
// confirmation, and a choice between several options (where it was sold,
// which bale, camera or gallery).
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, type } from './theme';

let queue = [];
const listeners = new Set();
const emit = () => listeners.forEach((l) => l(queue[0] || null));

export const Alert = {
  alert(title, message, buttons) {
    const list = buttons?.length ? buttons : [{ text: 'OK' }];
    queue = [...queue, { title, message, buttons: list }];
    emit();
  },
};

function close(button) {
  queue = queue.slice(1);
  emit();
  // Run after the dialog is gone, so a follow-up Alert.alert opens cleanly.
  if (button?.onPress) setTimeout(() => button.onPress(), 0);
}

export function AlertHost() {
  const [current, setCurrent] = useState(queue[0] || null);
  useEffect(() => {
    listeners.add(setCurrent);
    return () => listeners.delete(setCurrent);
  }, []);
  if (!current) return null;

  const cancel = current.buttons.find((b) => b.style === 'cancel');
  const others = current.buttons.filter((b) => b !== cancel);
  const row = current.buttons.length <= 2;
  const ordered = cancel ? [cancel, ...others] : others;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => close(cancel)}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => cancel && close(cancel)} accessibilityLabel="Cerrar" />
        <View style={styles.card} accessibilityRole="alert" accessibilityViewIsModal>
          <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 8 }}>
            {current.title ? <Text style={styles.title}>{current.title}</Text> : null}
            {current.message ? <Text style={styles.message}>{current.message}</Text> : null}
          </ScrollView>
          <View style={row ? styles.row : styles.column}>
            {(row ? ordered : [...others, ...(cancel ? [cancel] : [])]).map((b, i) => (
              <Pressable
                key={`${b.text}-${i}`}
                onPress={() => close(b)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.button,
                  row && { flex: 1 },
                  b.style === 'cancel' ? styles.secondary : b.style === 'destructive' ? styles.destructive : styles.primary,
                  pressed && { opacity: 0.8 },
                ]}
              >
                <Text style={[styles.buttonText, { color: b.style === 'cancel' ? colors.ink : b.style === 'destructive' ? colors.danger : colors.brandInk }]}>{b.text}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 24 },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 20, gap: 16, width: '100%', maxWidth: 420, alignSelf: 'center' },
  title: { ...type.heading, fontSize: 18 },
  message: { ...type.body, color: colors.muted, lineHeight: 22 },
  row: { flexDirection: 'row', gap: 10 },
  column: { gap: 8 },
  button: { minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, borderWidth: 1 },
  primary: { backgroundColor: colors.brand, borderColor: colors.brand },
  secondary: { backgroundColor: colors.surface, borderColor: colors.line },
  destructive: { backgroundColor: colors.surface, borderColor: colors.line },
  buttonText: { fontSize: 16, fontWeight: '600' },
});
