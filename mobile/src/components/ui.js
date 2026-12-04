import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, STATUS_COLORS, STATUS_LABELS } from '../lib/theme';

export function Button({ title, onPress, variant = 'primary', disabled, loading, style }) {
  const palette = {
    primary: { bg: colors.brand, fg: colors.brandInk, border: colors.brand },
    secondary: { bg: colors.surface, fg: colors.ink, border: colors.line },
    accent: { bg: colors.accent, fg: '#fff', border: colors.accent },
    danger: { bg: colors.surface, fg: colors.danger, border: colors.line },
    instagram: { bg: '#c13584', fg: '#fff', border: '#c13584' },
  }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: palette.bg, borderColor: palette.border, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={palette.fg} /> : <Text style={[styles.buttonText, { color: palette.fg }]}>{title}</Text>}
    </Pressable>
  );
}

export function Chip({ label, selected, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[styles.chip, selected && styles.chipSelected]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

export function StatusBadge({ status }) {
  return (
    <View style={[styles.badge, { backgroundColor: STATUS_COLORS[status] || colors.muted }]}>
      <Text style={styles.badgeText}>{STATUS_LABELS[status] || status}</Text>
    </View>
  );
}

export function Empty({ text }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 50,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  buttonText: { fontSize: 16, fontWeight: '600' },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    marginRight: 8,
    marginBottom: 8,
  },
  chipSelected: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { color: colors.ink, fontSize: 15 },
  chipTextSelected: { color: colors.brandInk, fontWeight: '600' },
  badge: { alignSelf: 'flex-start', paddingVertical: 3, paddingHorizontal: 10, borderRadius: 999 },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  empty: { padding: 40, alignItems: 'center' },
  emptyText: { color: colors.muted, fontSize: 16, textAlign: 'center' },
});
