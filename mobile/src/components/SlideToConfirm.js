// "Deslizá para confirmar": for actions that move money (confirming a paid
// reservation). A swipe can't happen by accident in a pocket or while
// scrolling, unlike a tap. Built on PanResponder + Animated (React Native
// core), so no gesture library is needed. Screen readers get a plain button.
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { haptics } from '../lib/haptics';
import { colors } from '../lib/theme';

const KNOB = 52;

export function SlideToConfirm({ label, onConfirm, disabled }) {
  const [width, setWidth] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const max = Math.max(width - KNOB - 8, 1);
  const maxRef = useRef(max);
  const onConfirmRef = useRef(onConfirm);
  useEffect(() => {
    maxRef.current = max;
    onConfirmRef.current = onConfirm;
  });
  const [screenReader, setScreenReader] = useState(false);
  useEffect(() => {
    if (Platform.OS === 'web') return undefined; // react-native-web always answers "on"
    let live = true;
    AccessibilityInfo.isScreenReaderEnabled().then((on) => live && setScreenReader(on)).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setScreenReader);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);

  const reset = () => Animated.spring(x, { toValue: 0, useNativeDriver: false, bounciness: 6 }).start();

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => haptics.tap(),
      onPanResponderMove: (_, g) => x.setValue(Math.min(Math.max(g.dx, 0), maxRef.current)),
      onPanResponderRelease: (_, g) => {
        if (g.dx >= maxRef.current * 0.85) {
          Animated.timing(x, { toValue: maxRef.current, duration: 80, useNativeDriver: false }).start(() => {
            haptics.success();
            onConfirmRef.current?.();
            reset();
          });
        } else reset();
      },
      onPanResponderTerminate: reset,
    }),
  ).current;

  if (screenReader) {
    return (
      <Pressable accessibilityRole="button" onPress={onConfirm} disabled={disabled} style={[styles.track, styles.a11y]}>
        <Text style={styles.a11yText}>{label}</Text>
      </Pressable>
    );
  }

  const fill = x.interpolate({ inputRange: [0, max], outputRange: [KNOB + 8, width || KNOB + 8], extrapolate: 'clamp' });
  const hint = x.interpolate({ inputRange: [0, max * 0.6], outputRange: [1, 0], extrapolate: 'clamp' });
  return (
    <View
      style={[styles.track, disabled && { opacity: 0.5 }]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      pointerEvents={disabled ? 'none' : 'auto'}
      accessibilityLabel={label}
    >
      <Animated.View style={[styles.fill, { width: fill }]} />
      <Animated.Text style={[styles.label, { opacity: hint }]} numberOfLines={1}>
        {label}  ›››
      </Animated.Text>
      <Animated.View style={[styles.knob, { transform: [{ translateX: x }] }]} {...pan.panHandlers}>
        <Ionicons name="checkmark" size={26} color={colors.brand} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: KNOB + 8, alignSelf: 'stretch', borderRadius: (KNOB + 8) / 2, backgroundColor: colors.brand, justifyContent: 'center', overflow: 'hidden' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: colors.brandDeep, borderRadius: (KNOB + 8) / 2 },
  label: { position: 'absolute', left: KNOB + 16, right: 16, color: colors.brandInk, fontSize: 16, fontWeight: '600', textAlign: 'center' },
  knob: { position: 'absolute', left: 4, width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: colors.brandInk, alignItems: 'center', justifyContent: 'center' },
  a11y: { alignItems: 'center' },
  a11yText: { color: colors.brandInk, fontSize: 16, fontWeight: '600' },
});
