// View only: all logic lives in useLoginViewModel.
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { Button } from '../components/ui';
import { API_URL } from '../lib/config';
import { colors } from '../lib/theme';
import { useLoginViewModel } from '../viewmodels/useLoginViewModel';

export default function LoginScreen() {
  const vm = useLoginViewModel();
  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.box} keyboardShouldPersistTaps="handled">
        <Text style={styles.brand}>Avari</Text>
        <Text style={styles.subtitle}>Inventario y pedidos</Text>
        <TextInput
          style={styles.input}
          placeholder="Correo"
          placeholderTextColor={colors.muted}
          keyboardType="email-address"
          textContentType="username"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect={false}
          value={vm.email}
          onChangeText={vm.setEmail}
          returnKeyType="next"
        />
        <TextInput
          style={styles.input}
          placeholder="Contraseña"
          placeholderTextColor={colors.muted}
          secureTextEntry
          textContentType="password"
          autoComplete="current-password"
          value={vm.password}
          onChangeText={vm.setPassword}
          onSubmitEditing={vm.submit}
          returnKeyType="go"
          autoCapitalize="none"
        />
        {vm.error && (
          <Text style={styles.error} accessibilityRole="alert">
            {vm.error}
          </Text>
        )}
        {!vm.online && <Text style={styles.error}>Sin conexión</Text>}
        <Button title="Entrar" onPress={vm.submit} loading={vm.loading} disabled={!vm.canSubmit} />
        <Text style={styles.server}>Servidor: {API_URL}</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.brand },
  box: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 14, width: '100%', maxWidth: 480, alignSelf: 'center' },
  brand: { fontSize: 44, color: colors.brandInk, fontFamily: Platform.select({ ios: 'Georgia', default: 'serif' }), textAlign: 'center' },
  subtitle: { color: colors.brandInk, opacity: 0.8, textAlign: 'center', marginBottom: 20 },
  input: { backgroundColor: colors.surface, borderRadius: 12, padding: 14, fontSize: 17, color: colors.ink },
  error: { color: '#ffd7d2', textAlign: 'center' },
  server: { color: colors.brandInk, opacity: 0.5, textAlign: 'center', fontSize: 12, marginTop: 20 },
});
