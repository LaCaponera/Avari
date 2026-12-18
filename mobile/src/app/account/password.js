// Change password. View only: logic in useChangePasswordViewModel.
import { useRouter } from 'expo-router';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text } from 'react-native';
import { FormShell } from '../../components/FormShell';
import { PasswordInput } from '../../components/PasswordInput';
import { Button } from '../../components/ui';
import { Alert } from '../../lib/alert';
import { colors, type } from '../../lib/theme';
import { PASSWORD_MIN, useChangePasswordViewModel } from '../../viewmodels/useChangePasswordViewModel';

export default function ChangePasswordScreen() {
  const vm = useChangePasswordViewModel();
  const router = useRouter();

  async function save() {
    if (await vm.save()) {
      Alert.alert('Contraseña cambiada', 'Este teléfono sigue con la sesión abierta. Cualquier otro teléfono o computadora tendrá que entrar con la contraseña nueva.');
      router.back();
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <FormShell onSubmit={save}>
          <Text style={type.label}>Contraseña actual</Text>
          <PasswordInput value={vm.current} onChangeText={vm.setCurrent} accessibilityLabel="Contraseña actual" autoComplete="current-password" />
          <Text style={[type.label, styles.gap]}>Contraseña nueva</Text>
          <PasswordInput
            value={vm.next}
            onChangeText={vm.setNext}
            accessibilityLabel="Contraseña nueva"
            autoComplete="new-password"
            textContentType="newPassword"
          />
          <Text style={[styles.hint, vm.tooShort && styles.bad]}>Al menos {PASSWORD_MIN} caracteres.</Text>
          <Text style={type.label}>Repetí la contraseña nueva</Text>
          <PasswordInput
            value={vm.repeat}
            onChangeText={vm.setRepeat}
            onSubmitEditing={save}
            accessibilityLabel="Repetí la contraseña nueva"
            autoComplete="new-password"
            textContentType="newPassword"
          />
          {vm.mismatch && <Text style={[styles.hint, styles.bad]}>No coinciden.</Text>}
          {vm.error && (
            <Text style={[styles.hint, styles.bad]} accessibilityRole="alert">
              {vm.error}
            </Text>
          )}
          <Button title="Cambiar contraseña" onPress={save} loading={vm.saving} disabled={!vm.canSave} style={{ marginTop: 12 }} />
        </FormShell>
        <Text style={styles.note}>Al cambiarla se cierra la sesión en cualquier otro teléfono o computadora. Este teléfono sigue conectado.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 8, width: '100%', maxWidth: 520, alignSelf: 'center' },
  gap: { marginTop: 12 },
  hint: { color: colors.muted, fontSize: 13, marginBottom: 8 },
  bad: { color: colors.danger },
  note: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 16 },
});
