import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button } from '../components/ui';
import { useAuth } from '../lib/auth';
import { API_URL } from '../lib/config';
import { colors } from '../lib/theme';

export default function LoginScreen() {
  const { login } = useAuth();
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    if (!password || loading) return;
    setLoading(true);
    setError(null);
    try {
      await login(password);
    } catch (e) {
      setError(e.message);
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.box}>
        <Text style={styles.brand}>Avari</Text>
        <Text style={styles.subtitle}>Inventario y pedidos</Text>
        <TextInput
          style={styles.input}
          placeholder="Contraseña"
          placeholderTextColor={colors.muted}
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={submit}
          returnKeyType="go"
          autoCapitalize="none"
        />
        {error && <Text style={styles.error}>{error}</Text>}
        <Button title="Entrar" onPress={submit} loading={loading} disabled={!password} />
        <Text style={styles.server}>Servidor: {API_URL}</Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.brand, justifyContent: 'center', padding: 24 },
  box: { gap: 14 },
  brand: { fontSize: 44, color: colors.brandInk, fontFamily: Platform.select({ ios: 'Georgia', default: 'serif' }), textAlign: 'center' },
  subtitle: { color: colors.brandInk, opacity: 0.8, textAlign: 'center', marginBottom: 20 },
  input: { backgroundColor: colors.surface, borderRadius: 12, padding: 14, fontSize: 17, color: colors.ink },
  error: { color: '#ffd7d2', textAlign: 'center' },
  server: { color: colors.brandInk, opacity: 0.5, textAlign: 'center', fontSize: 12, marginTop: 20 },
});
