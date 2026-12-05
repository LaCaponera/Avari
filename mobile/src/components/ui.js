import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { haptics } from '../lib/haptics';
import { colors, STATUS_COLORS, STATUS_LABELS, type } from '../lib/theme';

export function Button({ title, onPress, variant = 'primary', disabled, loading, style, icon }) {
  const palette = {
    primary: { bg: colors.brand, fg: colors.brandInk, border: colors.brand },
    dark: { bg: colors.ink, fg: colors.paper, border: colors.ink },
    secondary: { bg: colors.surface, fg: colors.ink, border: colors.line },
    accent: { bg: colors.ink, fg: colors.paper, border: colors.ink },
    danger: { bg: colors.surface, fg: colors.danger, border: colors.line },
    instagram: { bg: '#c13584', fg: '#fff', border: '#c13584' },
  }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled || loading), busy: Boolean(loading) }}
      onPress={(e) => {
        haptics.press();
        onPress?.(e);
      }}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: palette.bg, borderColor: palette.border, opacity: disabled ? 0.5 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={palette.fg} />
      ) : (
        <View style={styles.buttonInner}>
          {icon && <Ionicons name={icon} size={20} color={palette.fg} />}
          <Text style={[styles.buttonText, { color: palette.fg }]}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function Chip({ label, selected, onPress, icon }) {
  return (
    <Pressable
      onPress={() => {
        haptics.tap();
        onPress?.();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      hitSlop={4}
      style={({ pressed }) => [styles.chip, selected && styles.chipSelected, pressed && !selected && { backgroundColor: colors.paper2 }]}
    >
      {icon && <Ionicons name={icon} size={15} color={selected ? colors.paper : colors.ink} style={{ marginRight: 4 }} />}
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

export function StatusBadge({ status }) {
  const color = STATUS_COLORS[status] || colors.muted;
  return (
    <View style={[styles.badge, { borderColor: color }]}>
      <View style={[styles.badgeDot, { backgroundColor: color }]} />
      <Text style={[styles.badgeText, { color }]}>{STATUS_LABELS[status] || status}</Text>
    </View>
  );
}

// Empty list: an icon, one line that says why, and (when useful) the next step.
export function Empty({ icon = 'leaf-outline', title, text, action, onAction }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={28} color={colors.brand} />
      </View>
      {title && <Text style={styles.emptyTitle}>{title}</Text>}
      {text && <Text style={styles.emptyText}>{text}</Text>}
      {action && <Button title={action} onPress={onAction} variant="secondary" style={{ marginTop: 8, alignSelf: 'stretch' }} />}
    </View>
  );
}

// Placeholder blocks while the first load runs. One shared pulse, no library.
export function Skeleton({ style }) {
  const pulse = useRef(new Animated.Value(0.55)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.55, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return <Animated.View style={[styles.skeleton, style, { opacity: pulse }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />;
}

// A list row shaped like the real ones, repeated.
export function SkeletonRows({ count = 5, photo = true }) {
  return (
    <View accessibilityLabel="Cargando" accessible>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={styles.skeletonRow}>
          {photo && <Skeleton style={{ width: 72, aspectRatio: 4 / 5, borderRadius: 10 }} />}
          <View style={{ flex: 1, gap: 8, paddingVertical: 6 }}>
            <Skeleton style={{ height: 16, width: '70%' }} />
            <Skeleton style={{ height: 12, width: '40%' }} />
            <Skeleton style={{ height: 14, width: '30%' }} />
          </View>
        </View>
      ))}
    </View>
  );
}

export function SectionTitle({ children, right }) {
  return (
    <View style={styles.sectionTitleRow}>
      <Text style={type.label}>{children}</Text>
      {right}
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
  buttonInner: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  buttonText: { fontSize: 16, fontWeight: '600' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    marginRight: 8,
    marginBottom: 8,
  },
  chipSelected: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { color: colors.ink, fontSize: 15 },
  chipTextSelected: { color: colors.paper, fontWeight: '600' },
  badge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, paddingVertical: 3, paddingHorizontal: 9, borderRadius: 999, borderWidth: 1 },
  badgeDot: { width: 7, height: 7, borderRadius: 4 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  empty: { padding: 32, alignItems: 'center', gap: 6, maxWidth: 420, alignSelf: 'center' },
  emptyIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.paper2, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  emptyTitle: { ...type.title, textAlign: 'center' },
  emptyText: { color: colors.muted, fontSize: 15, textAlign: 'center', lineHeight: 21 },
  skeleton: { backgroundColor: colors.paper2, borderRadius: 6 },
  skeletonRow: { flexDirection: 'row', gap: 12, marginHorizontal: 12, marginBottom: 10, padding: 10, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
