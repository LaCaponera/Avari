// Full-screen review of a garment's photos: swipe through all of them, then
// for each one: make it the cover, take it again, or remove it.
// View only: the actions come in as callbacks (the ViewModel does the work).
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { haptics } from '../lib/haptics';
import { colors, fonts } from '../lib/theme';
import { PHOTO_STEPS } from './GuidedCamera';

const titleOf = (label) => PHOTO_STEPS.find((s) => s.label === label)?.title || null;

// photos: [{ key, uri, label }] with the cover first.
export function PhotoReview({ visible, photos, start = 0, busy, title = 'Tus fotos', onClose, onMakeCover, onRetake, onRemove, canRemove = true }) {
  const { width, height } = useWindowDimensions();
  const list = useRef(null);
  const [index, setIndex] = useState(start);
  const photoW = Math.min(width - 32, (height - 330) * 0.8);

  useEffect(() => {
    if (!visible) return;
    setIndex(start);
    requestAnimationFrame(() => list.current?.scrollToOffset({ offset: start * width, animated: false }));
  }, [visible, start, width]);

  // When the list changes (cover moved, a photo removed) stay on a valid page.
  const safe = Math.min(index, Math.max(photos.length - 1, 0));
  const current = photos[safe];
  const go = (i) => {
    haptics.tap();
    setIndex(i);
    list.current?.scrollToOffset({ offset: i * width, animated: true });
  };
  if (!current) return null;
  const isCover = safe === 0;
  const name = titleOf(current.label);

  return (
    <Modal visible={visible} animationType="fade" presentationStyle="fullScreen" onRequestClose={onClose} statusBarTranslucent>
      <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
        <View style={styles.top}>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Listo, volver">
            <Text style={styles.doneText}>Listo</Text>
          </Pressable>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.count}>
            {safe + 1}/{photos.length}
          </Text>
        </View>

        <FlatList
          ref={list}
          data={photos}
          keyExtractor={(p) => p.key}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
          renderItem={({ item, index: i }) => (
            <View style={{ width, alignItems: 'center', justifyContent: 'center' }}>
              <View>
                <Image
                  source={{ uri: item.uri }}
                  style={{ width: photoW, aspectRatio: 4 / 5, borderRadius: 12, backgroundColor: '#2a2826' }}
                  accessibilityLabel={`Foto ${i + 1}${item.label ? `, ${titleOf(item.label) || item.label}` : ''}${i === 0 ? ', portada' : ''}`}
                />
                {i === 0 && (
                  <View style={styles.coverBadge}>
                    <Ionicons name="star" size={13} color={colors.brandInk} />
                    <Text style={styles.coverBadgeText}>Portada</Text>
                  </View>
                )}
              </View>
            </View>
          )}
        />

        <Text style={styles.caption}>
          {isCover ? 'Esta es la portada: la que se ve en el catálogo y en Instagram.' : `${name || `Foto ${safe + 1}`} · deslizá para ver las demás`}
        </Text>

        <View style={styles.thumbs}>
          {photos.map((p, i) => (
            <Pressable key={p.key} onPress={() => go(i)} accessibilityRole="button" accessibilityLabel={`Ver foto ${i + 1}`}>
              <Image source={{ uri: p.uri }} style={[styles.thumb, i === safe && styles.thumbOn]} />
              {i === 0 && <Ionicons name="star" size={12} color={colors.brandInk} style={styles.thumbStar} />}
            </Pressable>
          ))}
        </View>

        <View style={styles.actions}>
          <Action
            icon={isCover ? 'star' : 'star-outline'}
            label={isCover ? 'Es la portada' : 'Hacer portada'}
            disabled={isCover || busy}
            onPress={() => {
              haptics.success();
              onMakeCover(safe);
              go(0);
            }}
          />
          {onRetake && <Action icon="camera-reverse-outline" label="Repetir" disabled={busy} onPress={() => onRetake(safe)} />}
          <Action icon="trash-outline" label="Quitar" danger disabled={busy || !canRemove || photos.length < 2} onPress={() => onRemove(safe)} />
        </View>
        {busy && <ActivityIndicator color={colors.brandInk} style={{ marginBottom: 8 }} />}
      </SafeAreaView>
    </Modal>
  );
}

function Action({ icon, label, onPress, disabled, danger }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [styles.action, pressed && { opacity: 0.7 }, disabled && { opacity: 0.35 }]} accessibilityRole="button" accessibilityState={{ disabled }}>
      <Ionicons name={icon} size={24} color={danger ? '#ffb4ab' : colors.brandInk} />
      <Text style={[styles.actionText, danger && { color: '#ffb4ab' }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#141312' },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10 },
  doneText: { color: colors.brandInk, fontSize: 17, fontWeight: '700' },
  title: { fontFamily: fonts.serif, fontSize: 20, color: colors.brandInk },
  count: { color: colors.brandInk, opacity: 0.8, fontVariant: ['tabular-nums'], minWidth: 40, textAlign: 'right' },
  coverBadge: { position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.brand, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  coverBadgeText: { color: colors.brandInk, fontWeight: '700', fontSize: 12 },
  caption: { color: colors.brandInk, opacity: 0.85, textAlign: 'center', paddingHorizontal: 24, marginTop: 10, fontSize: 14 },
  thumbs: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 14 },
  thumb: { width: 44, height: 55, borderRadius: 6, opacity: 0.55 },
  thumbOn: { opacity: 1, borderWidth: 2, borderColor: colors.brandInk },
  thumbStar: { position: 'absolute', top: 3, left: 3 },
  actions: { flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 12, paddingVertical: 18 },
  action: { alignItems: 'center', gap: 6, minWidth: 92, paddingVertical: 6 },
  actionText: { color: colors.brandInk, fontSize: 14, fontWeight: '600' },
});
