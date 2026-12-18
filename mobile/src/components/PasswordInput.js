// Password field with an eye button to show or hide what is typed.
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { colors } from '../lib/theme';

export function PasswordInput({ style, autoComplete = 'current-password', textContentType = 'password', ...props }) {
  const [visible, setVisible] = useState(false);
  return (
    <View style={[styles.wrap, style]}>
      <TextInput
        {...props}
        style={styles.input}
        placeholderTextColor={colors.muted}
        secureTextEntry={!visible}
        textContentType={textContentType}
        autoComplete={autoComplete}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
      />
      <Pressable
        onPress={() => setVisible((v) => !v)}
        style={styles.eye}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
      >
        <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={22} color={colors.muted} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.line },
  input: { flex: 1, padding: 14, fontSize: 17, color: colors.ink },
  eye: { paddingHorizontal: 14, paddingVertical: 12 },
});
