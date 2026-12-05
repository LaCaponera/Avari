// Cross-platform "type an amount" dialog (Alert.prompt exists only on iOS).
//
//   const prompt = usePrompt();
//   const n = await prompt.ask({ title: '¿Cuánto pagó?', initial: 350 });   // number | null
//   ...
//   return <>{...}{prompt.element}</>;
import { useCallback, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { parseAmount } from '../lib/money';
import { colors } from '../lib/theme';
import { Button } from './ui';

export function usePrompt() {
  const [state, setState] = useState(null); // { title, message, initial, confirm, min }
  const [text, setText] = useState('');
  const [error, setError] = useState(null);
  const resolver = useRef(null);

  const ask = useCallback((options) => {
    setText(options.initial === undefined || options.initial === null ? '' : String(options.initial));
    setError(null);
    setState(options);
    return new Promise((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const finish = (value) => {
    setState(null);
    resolver.current?.(value);
    resolver.current = null;
  };

  const submit = () => {
    const n = parseAmount(text);
    if (n === null || n < (state?.min ?? 1)) {
      setError('Escribí un monto válido.');
      return;
    }
    finish(n);
  };

  const element = (
    <Modal visible={Boolean(state)} transparent animationType="fade" onRequestClose={() => finish(null)} supportedOrientations={['portrait', 'landscape']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => finish(null)} accessibilityLabel="Cancelar" />
        <View style={styles.card} accessibilityViewIsModal>
          <Text style={styles.title}>{state?.title}</Text>
          {state?.message ? <Text style={styles.message}>{state.message}</Text> : null}
          <View style={styles.inputRow}>
            <Text style={styles.currency}>C$</Text>
            <TextInput
              style={styles.input}
              value={text}
              onChangeText={(t) => setText(t.replace(/[^\d]/g, ''))}
              keyboardType="number-pad"
              autoFocus
              selectTextOnFocus
              onSubmitEditing={submit}
              returnKeyType="done"
              accessibilityLabel={state?.title}
              maxLength={8}
            />
          </View>
          {error && <Text style={styles.error}>{error}</Text>}
          <View style={styles.actions}>
            <Button title="Cancelar" variant="secondary" onPress={() => finish(null)} style={{ flex: 1 }} />
            <Button title={state?.confirm || 'Guardar'} onPress={submit} style={{ flex: 1 }} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );

  return { ask, element };
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', padding: 24 },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 20, gap: 12, width: '100%', maxWidth: 420, alignSelf: 'center' },
  title: { fontSize: 18, fontWeight: '700', color: colors.ink },
  message: { color: colors.muted, fontSize: 15 },
  inputRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 14 },
  currency: { fontSize: 22, color: colors.muted, marginRight: 6 },
  input: { flex: 1, fontSize: 26, fontWeight: '600', paddingVertical: 12, color: colors.ink },
  error: { color: colors.danger },
  actions: { flexDirection: 'row', gap: 10 },
});
