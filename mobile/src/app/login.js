// View only: all logic lives in useLoginViewModel.
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { FormShell } from '../components/FormShell';
import { PasswordInput } from '../components/PasswordInput';
import { Button } from '../components/ui';
import { API_URL } from '../lib/config';
import { colors, fonts } from '../lib/theme';
import { useLoginViewModel } from '../viewmodels/useLoginViewModel';

export default function LoginScreen() {
  const vm = useLoginViewModel();
  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.box} keyboardShouldPersistTaps="handled">
        <Text style={styles.brand}>Avari</Text>
        <Text style={styles.subtitle}>Inventario y pedidos</Text>
        <FormShell onSubmit={vm.submit}>
        <TextInput
          style={styles.input}
          placeholder="Correo"
          placeholderTextColor={colors.muted}
          keyboardType="email-address"
          textContentType="username"
          // "username" is what browsers' password managers pair with the password.
          autoComplete={Platform.OS === 'web' ? 'username' : 'email'}
          autoCapitalize="none"
          autoCorrect={false}
          value={vm.email}
          onChangeText={vm.setEmail}
          returnKeyType="next"
          accessibilityLabel="Correo"
        />
        <PasswordInput
          placeholder="Contraseña"
          value={vm.password}
          onChangeText={vm.setPassword}
          onSubmitEditing={vm.submit}
          returnKeyType="go"
          accessibilityLabel="Contraseña"
        />
        {vm.expired && !vm.error && (
          <Text style={styles.notice} accessibilityRole="alert">
            Tu sesión venció. Si tenías cambios sin enviar, siguen guardados: entrá con la misma cuenta y se envían solos.
          </Text>
        )}
        {vm.error && (
          <Text style={styles.error} accessibilityRole="alert">
            {vm.error}
          </Text>
        )}
        {!vm.online && <Text style={styles.error}>Sin conexión</Text>}
        <Button title="Entrar" onPress={vm.submit} loading={vm.loading} disabled={!vm.canSubmit} />
        </FormShell>
        <Text style={styles.server}>Servidor: {API_URL}</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.brand },
  box: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 14, width: '100%', maxWidth: 480, alignSelf: 'center' },
  brand: { fontSize: 52, lineHeight: 58, letterSpacing: 2, color: colors.brandInk, fontFamily: fonts.serif, textAlign: 'center' },
  subtitle: { color: colors.brandInk, opacity: 0.8, textAlign: 'center', marginBottom: 20 },
  input: { backgroundColor: colors.surface, borderRadius: 12, padding: 14, fontSize: 17, color: colors.ink },
  error: { color: '#ffd7d2', textAlign: 'center' },
  notice: { color: colors.brandInk, textAlign: 'center', lineHeight: 20, opacity: 0.9 },
  server: { color: colors.brandInk, opacity: 0.5, textAlign: 'center', fontSize: 12, marginTop: 20 },
});
