// Guided camera for a new garment: front → back → label, always inside the
// same 4:5 frame the website and Instagram use, so every garment looks alike.
// Hardware only: it hands the photos back with onDone and stores nothing.
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, Modal, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { haptics } from '../lib/haptics';
import { colors, fonts } from '../lib/theme';

export const PHOTO_STEPS = [
  { label: 'frente', title: 'Frente', tip: 'Prenda entera, centrada, sobre fondo claro.' },
  { label: 'espalda', title: 'Espalda', tip: 'Misma distancia y misma luz que el frente.' },
  { label: 'etiqueta', title: 'Etiqueta', tip: 'Acercate: marca y talla tienen que leerse.' },
  { label: 'detalle', title: 'Detalle', tip: 'Tela, botones o algún desgaste que convenga mostrar.' },
];

// retake: a label ('frente', 'espalda'...) to shoot one photo again, alone.
export function GuidedCamera({ visible, max = 6, startWith = 0, retake = null, onDone, onClose }) {
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [shots, setShots] = useState([]);
  const [torch, setTorch] = useState(false);
  const { width, height } = useWindowDimensions();

  const retakeStep = retake ? PHOTO_STEPS.find((s) => s.label === retake) || { label: retake, title: 'Otra vez', tip: 'Mismo encuadre que las demás.' } : null;
  const step = retakeStep || PHOTO_STEPS[Math.min(startWith + shots.length, PHOTO_STEPS.length - 1)];
  const limit = retake ? 1 : max;
  const full = shots.length >= limit;
  // The preview is 3:4, like the photo the sensor takes, so what you see is
  // what gets uploaded. The 4:5 frame inside it is what the website shows.
  const boxW = Math.min(width, (height - 260) * 0.75);
  const boxH = boxW * (4 / 3);
  const frameH = boxW * (5 / 4);

  function finish(list = shots) {
    setShots([]);
    setReady(false);
    onDone(list);
  }

  function close() {
    setShots([]);
    setReady(false);
    onClose();
  }

  async function shoot() {
    if (!ready || busy || full) return;
    setBusy(true);
    haptics.shutter();
    try {
      const pic = await camera.current.takePictureAsync({ quality: 0.8, exif: false, shutterSound: false });
      const next = [...shots, { uri: pic.uri, width: pic.width, height: pic.height, mimeType: 'image/jpeg', label: step.label }];
      setShots(next);
      // The three main photos done: offer to finish, but allow detail shots.
      if (next.length >= limit) finish(next);
    } catch {
      haptics.warning();
    } finally {
      setBusy(false);
    }
  }

  const undo = () => {
    haptics.tap();
    setShots((s) => s.slice(0, -1));
  };

  let body;
  if (!permission) {
    body = <ActivityIndicator color={colors.brandInk} style={{ flex: 1 }} />;
  } else if (!permission.granted) {
    body = (
      <View style={styles.permission}>
        <Ionicons name="camera-outline" size={40} color={colors.brandInk} />
        <Text style={styles.permTitle}>Avari necesita la cámara</Text>
        <Text style={styles.permText}>Solo para fotografiar las prendas que publicás. Nada se guarda fuera de la app.</Text>
        <Pressable style={styles.permButton} onPress={permission.canAskAgain ? requestPermission : () => Linking.openSettings()} accessibilityRole="button">
          <Text style={styles.permButtonText}>{permission.canAskAgain ? 'Permitir cámara' : 'Abrir Ajustes'}</Text>
        </Pressable>
      </View>
    );
  } else {
    body = (
      <>
        <View style={styles.stepBar}>
          {retakeStep && (
            <View style={[styles.stepPill, styles.stepNow]}>
              <Ionicons name="refresh" size={13} color={colors.ink} />
              <Text style={[styles.stepText, { color: colors.ink }]}>Repetir: {retakeStep.title}</Text>
            </View>
          )}
          {!retakeStep && PHOTO_STEPS.slice(0, 3).map((s, i) => {
            const done = i < startWith + shots.length;
            const now = i === startWith + shots.length;
            return (
              <View key={s.label} style={[styles.stepPill, now && styles.stepNow, done && styles.stepDone]}>
                {done && <Ionicons name="checkmark" size={13} color={colors.ink} />}
                <Text style={[styles.stepText, (now || done) && { color: colors.ink }]}>{s.title}</Text>
              </View>
            );
          })}
        </View>

        <View style={{ width: boxW, height: boxH, alignSelf: 'center', overflow: 'hidden', borderRadius: 4 }}>
          <CameraView
            ref={camera}
            style={StyleSheet.absoluteFill}
            facing="back"
            ratio={Platform.OS === 'android' ? '4:3' : undefined}
            enableTorch={torch}
            onCameraReady={() => setReady(true)}
            accessibilityLabel={`Cámara. Foto: ${step.title}`}
          />
          {/* Outside the 4:5 frame is shaded: it will be cut. */}
          <View style={[styles.shade, { top: 0, height: (boxH - frameH) / 2 }]} />
          <View style={[styles.shade, { bottom: 0, height: (boxH - frameH) / 2 }]} />
          <View pointerEvents="none" style={[styles.frame, { top: (boxH - frameH) / 2, height: frameH }]}>
            {['tl', 'tr', 'bl', 'br'].map((c) => (
              <View key={c} style={[styles.corner, styles[c]]} />
            ))}
            {step.label !== 'etiqueta' && <View style={styles.rail} />}
          </View>
          {!ready && <ActivityIndicator color={colors.brandInk} style={StyleSheet.absoluteFill} />}
        </View>

        <Text style={styles.tip} accessibilityLiveRegion="polite">
          <Text style={{ fontFamily: fonts.serif, fontSize: 18 }}>{full ? 'Listo' : step.title}</Text>
          {full ? `  ·  ${limit} fotos es el máximo` : `  ·  ${step.tip}`}
        </Text>

        <View style={styles.controls}>
          <View style={styles.thumbs}>
            {shots.slice(-3).map((s, i) => (
              <Image key={s.uri} source={{ uri: s.uri }} style={[styles.thumb, { marginLeft: i ? -18 : 0 }]} />
            ))}
            {shots.length > 0 && (
              <Pressable onPress={undo} style={styles.undo} accessibilityRole="button" accessibilityLabel="Repetir la última foto" hitSlop={8}>
                <Ionicons name="arrow-undo" size={18} color={colors.brandInk} />
              </Pressable>
            )}
          </View>
          <Pressable
            onPress={shoot}
            disabled={!ready || busy || full}
            style={({ pressed }) => [styles.shutter, (pressed || busy) && { transform: [{ scale: 0.92 }] }, (!ready || full) && { opacity: 0.4 }]}
            accessibilityRole="button"
            accessibilityLabel={`Tomar foto: ${step.title}`}
          >
            <View style={styles.shutterInner} />
          </Pressable>
          <Pressable
            onPress={() => finish()}
            disabled={!shots.length}
            style={[styles.done, !shots.length && { opacity: 0.35 }]}
            accessibilityRole="button"
            accessibilityLabel={`Usar ${shots.length} foto${shots.length === 1 ? '' : 's'}`}
          >
            <Text style={styles.doneText}>Listo{shots.length ? ` (${shots.length})` : ''}</Text>
          </Pressable>
        </View>
      </>
    );
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={close} statusBarTranslucent>
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <View style={styles.top}>
          <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel="Cerrar la cámara">
            <Ionicons name="close" size={28} color={colors.brandInk} />
          </Pressable>
          <Text style={styles.brand}>AVARI</Text>
          <Pressable onPress={() => setTorch((t) => !t)} hitSlop={10} accessibilityRole="switch" accessibilityState={{ checked: torch }} accessibilityLabel="Linterna">
            <Ionicons name={torch ? 'flash' : 'flash-off'} size={24} color={colors.brandInk} />
          </Pressable>
        </View>
        {body}
      </SafeAreaView>
    </Modal>
  );
}

const C = 26;
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#141312' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 },
  brand: { fontFamily: fonts.serif, fontSize: 20, color: colors.brandInk, letterSpacing: 2 },
  stepBar: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 10 },
  stepPill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(246,238,230,0.3)' },
  stepNow: { backgroundColor: colors.brandInk, borderColor: colors.brandInk },
  stepDone: { backgroundColor: 'rgba(246,238,230,0.75)', borderColor: 'transparent' },
  stepText: { color: colors.brandInk, fontSize: 13, fontWeight: '600' },
  shade: { position: 'absolute', left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.55)' },
  frame: { position: 'absolute', left: 0, right: 0 },
  corner: { position: 'absolute', width: C, height: C, borderColor: colors.brandInk },
  tl: { top: 8, left: 8, borderTopWidth: 2, borderLeftWidth: 2 },
  tr: { top: 8, right: 8, borderTopWidth: 2, borderRightWidth: 2 },
  bl: { bottom: 8, left: 8, borderBottomWidth: 2, borderLeftWidth: 2 },
  br: { bottom: 8, right: 8, borderBottomWidth: 2, borderRightWidth: 2 },
  // Where the hanger goes: same height as the sample photos on the website.
  rail: { position: 'absolute', top: '9%', left: '38%', right: '38%', height: 1.5, backgroundColor: 'rgba(246,238,230,0.6)' },
  tip: { color: colors.brandInk, textAlign: 'center', paddingHorizontal: 24, marginTop: 12, fontSize: 14, lineHeight: 20 },
  controls: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, minHeight: 110 },
  thumbs: { width: 96, flexDirection: 'row', alignItems: 'center' },
  thumb: { width: 40, height: 50, borderRadius: 6, borderWidth: 2, borderColor: colors.brandInk, backgroundColor: '#333' },
  undo: { position: 'absolute', right: 0, top: -30, width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(246,238,230,0.15)', alignItems: 'center', justifyContent: 'center' },
  shutter: { width: 78, height: 78, borderRadius: 39, borderWidth: 4, borderColor: colors.brandInk, alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 62, height: 62, borderRadius: 31, backgroundColor: colors.brandInk },
  done: { width: 96, alignItems: 'flex-end' },
  doneText: { color: colors.brandInk, fontSize: 17, fontWeight: '700' },
  permission: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 },
  permTitle: { fontFamily: fonts.serif, fontSize: 24, color: colors.brandInk, textAlign: 'center' },
  permText: { color: colors.brandInk, opacity: 0.8, textAlign: 'center', fontSize: 15, lineHeight: 21 },
  permButton: { marginTop: 8, backgroundColor: colors.brandInk, paddingHorizontal: 22, paddingVertical: 14, borderRadius: 12 },
  permButtonText: { color: colors.brand, fontWeight: '700', fontSize: 16 },
});
