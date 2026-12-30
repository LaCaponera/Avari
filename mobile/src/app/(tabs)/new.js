// "Nueva prenda". View only: photos, validation, publishing and the offline
// queue live in useNewItemViewModel; the camera is GuidedCamera.
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Alert } from '../../lib/alert';
import { GuidedCamera } from '../../components/GuidedCamera';
import { OptionPicker } from '../../components/OptionPicker';
import { PhotoReview } from '../../components/PhotoReview';
import { UploadQueue } from '../../components/UploadQueue';
import { Button, Chip } from '../../components/ui';
import { colors, type } from '../../lib/theme';
import { SIZES, useNewItemViewModel } from '../../viewmodels/useNewItemViewModel';

export default function NewItemScreen() {
  const router = useRouter();
  const vm = useNewItemViewModel();
  const { width, height } = useWindowDimensions();
  const landscape = width > height;
  const [camera, setCamera] = useState(false);
  const [review, setReview] = useState(null); // index shown in the photo review, or null
  const [retake, setRetake] = useState(null); // index being shot again, or null
  const [picker, setPicker] = useState(null); // 'category' | 'garment' | 'brand' | 'color' | null

  async function pickLibrary() {
    const r = await vm.pickFromLibrary();
    if (r === 'denied') Alert.alert('Permiso necesario', 'Activá el acceso a Fotos en Ajustes para elegir fotos de la galería.');
    if (r === 'full') Alert.alert('Ya tenés todas', `Cada prenda lleva hasta ${vm.maxPhotos} fotos.`);
  }

  const photoMenu = (i) => setReview(i);

  const [toast, setToast] = useState(null);
  const scroller = useRef(null);
  async function publish() {
    try {
      const r = await vm.publish();
      if (!r) return;
      // No waiting: the garment is in the upload queue and the form is clear.
      setToast(r.online ? `«${r.label.replace(/^Publicar\s*/, '')}» se está subiendo. Ya podés cargar la siguiente.` : 'Guardada en el teléfono. Se sube sola al volver la señal.');
      setTimeout(() => setToast(null), 4000);
      scroller.current?.scrollTo({ y: 0, animated: true }); // the queue and the empty photo box are up there
    } catch (e) {
      Alert.alert('No se pudo guardar', `${e.message}\n\nTus datos siguen aquí. Podés intentar de nuevo.`);
    }
  }

  // A way out: clear everything and start this garment again.
  const hasDraft = vm.photos.length > 0 || Object.values(vm.form).some((v) => String(v).trim());
  function discard() {
    Alert.alert('¿Descartar esta prenda?', 'Se borran las fotos y los datos que cargaste. Las prendas que ya se están subiendo no se tocan.', [
      { text: 'Seguir editando', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: vm.reset },
    ]);
  }

  const err = (name) => vm.missing.includes(name) && styles.missing;
  // Landscape: keep the photo from filling the whole screen.
  const photoSize = landscape ? { width: Math.min(height * 0.6, 320), alignSelf: 'center' } : null;
  const { form, set } = vm;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <ScrollView ref={scroller} contentContainerStyle={[styles.content, { maxWidth: 720, width: '100%', alignSelf: 'center' }]} keyboardShouldPersistTaps="handled">
        {toast && (
          <View style={styles.toast} accessibilityLiveRegion="polite">
            <Ionicons name="cloud-upload-outline" size={18} color={colors.paper} />
            <Text style={styles.toastText}>{toast}</Text>
          </View>
        )}
        <UploadQueue />
        {!vm.online && <Text style={styles.offline}>Sin conexión: podés cargar la prenda igual y se publicará al volver la señal.</Text>}
        {vm.canRepeat && (
          <Pressable style={styles.repeat} onPress={vm.repeatLast} accessibilityRole="button" accessibilityHint="Copia categoría, prenda, marca, talla, precio, estado y costo de la anterior">
            <Ionicons name="copy-outline" size={18} color={colors.brand} />
            <Text style={styles.repeatText}>Repetir datos de la última prenda</Text>
          </Pressable>
        )}
        {vm.photos.length ? (
          <>
            <Pressable onPress={() => photoMenu(0)} accessibilityLabel="Portada. Tocá para ver todas las fotos">
              <Image source={{ uri: vm.photos[0].uri }} style={[styles.preview, photoSize]} />
              <View style={styles.coverTag}>
                <Ionicons name="star" size={12} color={colors.brandInk} />
                <Text style={styles.coverTagText}>Portada</Text>
              </View>
              <View style={styles.seeAll}>
                <Ionicons name="expand-outline" size={14} color={colors.paper} />
                <Text style={styles.seeAllText}>Ver las {vm.photos.length}</Text>
              </View>
            </Pressable>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
              {vm.photos.map((p, i) => (
                <Pressable key={p.uri} onPress={() => photoMenu(i)} accessibilityLabel={`Foto ${i + 1}${p.label ? `, ${p.label}` : ''}${i === 0 ? ', portada' : ''}. Tocá para verla`}>
                  <Image source={{ uri: p.uri }} style={[styles.thumb, i === 0 && styles.thumbCover]} />
                  {i === 0 && <Ionicons name="star" size={12} color={colors.brandInk} style={styles.thumbStar} />}
                  <Text style={styles.thumbLabel}>{i === 0 ? 'portada' : p.label || `foto ${i + 1}`}</Text>
                </Pressable>
              ))}
              {vm.photos.length < vm.maxPhotos && (
                <>
                  <Pressable style={styles.addThumb} onPress={() => setCamera(true)} accessibilityRole="button" accessibilityLabel="Agregar con la cámara">
                    <Ionicons name="camera-outline" size={22} color={colors.ink} />
                  </Pressable>
                  <Pressable style={styles.addThumb} onPress={pickLibrary} accessibilityRole="button" accessibilityLabel="Agregar de la galería">
                    <Ionicons name="images-outline" size={22} color={colors.ink} />
                  </Pressable>
                </>
              )}
            </ScrollView>
            <Text style={styles.previewHint}>
              Tocá una foto para verla, repetirla o elegir la portada · {vm.photos.length}/{vm.maxPhotos}
            </Text>
          </>
        ) : (
          <View style={[styles.photoBox, photoSize, err('photo')]}>
            <Ionicons name="shirt-outline" size={40} color={colors.muted} style={{ alignSelf: 'center' }} />
            <Text style={styles.photoBoxTitle}>Frente, espalda y etiqueta</Text>
            <Text style={styles.photoBoxText}>La cámara te guía foto por foto con el mismo encuadre de la web.</Text>
            <Button title="Abrir cámara guiada" icon="camera" onPress={() => setCamera(true)} />
            <Button title="Elegir de la galería" icon="images-outline" variant="secondary" onPress={pickLibrary} />
          </View>
        )}
        <GuidedCamera
          visible={camera}
          max={vm.maxPhotos - vm.photos.length}
          startWith={Math.min(vm.photos.length, 3)}
          onClose={() => setCamera(false)}
          onDone={(shots) => {
            setCamera(false);
            vm.addPhotos(shots);
            // Straight to the review: see every photo before going on.
            if (shots.length) setTimeout(() => setReview(Math.max(vm.photos.length, 0)), 350);
          }}
        />
        <GuidedCamera
          visible={retake !== null}
          retake={retake !== null ? vm.photos[retake]?.label || (retake === 0 ? 'frente' : 'detalle') : null}
          onClose={() => {
            const i = retake;
            setRetake(null);
            setTimeout(() => setReview(i), 350);
          }}
          onDone={(shots) => {
            const i = retake;
            setRetake(null);
            if (shots[0]) vm.replacePhoto(i, shots[0]);
            setTimeout(() => setReview(i), 350);
          }}
        />
        <PhotoReview
          visible={review !== null}
          start={review ?? 0}
          photos={vm.photos.map((p) => ({ key: p.uri, uri: p.uri, label: p.label }))}
          onClose={() => setReview(null)}
          onMakeCover={(i) => vm.makeCover(i)}
          onRetake={(i) => {
            setReview(null);
            setTimeout(() => setRetake(i), 350); // one modal at a time (iOS)
          }}
          onRemove={(i) => {
            vm.removePhoto(i);
            if (vm.photos.length <= 1) setReview(null);
          }}
        />

        <Text style={styles.label}>Categoría</Text>
        <View style={[styles.chips, err('category')]}>
          {vm.options.category.map((c) => (
            <Chip key={c.id} label={c.label} selected={form.category === c.id} onPress={() => set('category')(c.id)} />
          ))}
          {vm.options.category.length > 0 && <Chip label="+ Nueva" icon="add" onPress={() => setPicker('category')} />}
          {!vm.options.category.length && <Text style={styles.footnote}>Conectate una vez para cargar las categorías.</Text>}
        </View>

        <Text style={styles.label}>Prenda</Text>
        <View style={[styles.chips, err('garment')]}>
          {vm.options.garment.slice(0, 12).map((g) => (
            <Chip key={g.id} label={g.label} selected={form.garment === g.label} onPress={() => set('garment')(g.label)} />
          ))}
          {form.garment && !vm.options.garment.slice(0, 12).some((g) => g.label === form.garment) && <Chip label={form.garment} selected onPress={() => setPicker('garment')} />}
          <Chip label={vm.options.garment.length > 12 ? 'Más…' : '+ Otra'} icon={vm.options.garment.length > 12 ? 'list' : 'add'} onPress={() => setPicker('garment')} />
        </View>

        <Text style={styles.label}>Talla</Text>
        <View style={styles.chips}>
          {SIZES.map((s) => (
            <Chip key={s} label={s} selected={form.size === s} onPress={() => set('size')(s)} />
          ))}
        </View>
        <TextInput style={[styles.input, err('size')]} placeholder="Otra (ej.: 32, 8.5)" value={form.size} onChangeText={set('size')} maxLength={20} />

        <View style={styles.row}>
          <View style={styles.half}>
            <Text style={styles.label}>Marca</Text>
            <Pressable style={styles.select} onPress={() => setPicker('brand')} accessibilityRole="button" accessibilityLabel={`Marca: ${form.brand || 'sin elegir'}. Tocá para cambiarla`}>
              <Text style={[styles.selectText, !form.brand && styles.placeholder]} numberOfLines={1}>{form.brand || 'Elegir'}</Text>
              <Ionicons name="chevron-down" size={18} color={colors.muted} />
            </Pressable>
          </View>
          <View style={styles.half}>
            <Text style={styles.label}>Color</Text>
            <Pressable style={styles.select} onPress={() => setPicker('color')} accessibilityRole="button" accessibilityLabel={`Color: ${form.color || 'sin elegir'}. Tocá para cambiarlo`}>
              <Text style={[styles.selectText, !form.color && styles.placeholder]} numberOfLines={1}>{form.color || 'Elegir'}</Text>
              <Ionicons name="chevron-down" size={18} color={colors.muted} />
            </Pressable>
          </View>
        </View>
        <OptionPicker
          visible={picker !== null}
          title={{ category: 'Categoría', garment: 'Prenda', brand: 'Marca', color: 'Color' }[picker] || ''}
          options={picker ? vm.options[picker] : []}
          value={picker === 'category' ? form.category : picker ? form[picker] : ''}
          valueKey={picker === 'category' ? 'id' : 'label'}
          maxLength={picker === 'color' ? 30 : 40}
          allowNone={picker === 'brand' || picker === 'color'}
          noneLabel={picker === 'brand' ? 'Sin marca' : 'Sin color'}
          onClose={() => setPicker(null)}
          onPick={(o) => {
            if (picker === 'category') set('category')(o.id);
            else set(picker)(o ? o.label : '');
            setPicker(null);
          }}
          onAdd={async (label) => {
            const list = picker;
            setPicker(null);
            try {
              await vm.addOption(list, label);
            } catch (e) {
              Alert.alert('No se pudo agregar', e.message);
            }
          }}
        />

        <Text style={styles.label}>Estado</Text>
        <View style={styles.chips}>
          {vm.conditions.map((c) => (
            <Chip key={c.key} label={c.label} selected={form.condition === c.key} onPress={() => set('condition')(form.condition === c.key ? '' : c.key)} />
          ))}
        </View>

        <Text style={styles.label}>Precio (C$)</Text>
        <TextInput
          style={[styles.input, styles.price, err('priceCordobas')]}
          placeholder="350"
          keyboardType="number-pad"
          value={form.priceCordobas}
          onChangeText={set('priceCordobas')}
          maxLength={6}
        />

        <Text style={styles.label}>Costo (solo lo ves vos)</Text>
        <View style={styles.chips}>
          <Chip label="Por pieza" selected={vm.costMode === 'piece'} onPress={() => vm.setCostMode('piece')} />
          <Chip label="De una paca" selected={vm.costMode === 'bale'} onPress={() => vm.setCostMode('bale')} />
          <Chip label="Después" selected={vm.costMode === 'later'} onPress={() => vm.setCostMode('later')} />
        </View>
        {vm.costMode === 'piece' && (
          <>
            <TextInput style={styles.input} placeholder="Lo que te costó, ej.: 120" keyboardType="number-pad" value={vm.cost} onChangeText={vm.setCost} maxLength={6} />
            {vm.margin !== null && (
              <Text style={[styles.footnote, { color: vm.margin >= 0 ? colors.available : colors.danger, fontWeight: '600' }]}>
                Te deja C${vm.margin.toLocaleString('en-US')} ({Math.round((vm.margin / vm.price) * 100)}%)
              </Text>
            )}
          </>
        )}
        {vm.costMode === 'bale' && (
          <View style={[styles.chips, err('purchaseId')]}>
            {vm.purchases.slice(0, 8).map((p) => (
              <Chip key={p.id} label={p.name} selected={vm.purchaseId === p.id} onPress={() => vm.setPurchaseId(p.id)} />
            ))}
            <Chip label="+ Nueva paca" onPress={() => router.push('/purchase/new')} />
          </View>
        )}
        {vm.costMode === 'bale' && <Text style={styles.footnote}>La paca queda elegida para las próximas prendas.</Text>}

        <Text style={styles.label}>Detalles (opcional)</Text>
        <TextInput style={[styles.input, { minHeight: 70 }]} placeholder="Ej.: tela suave, corte recto" value={form.notes} onChangeText={set('notes')} multiline maxLength={500} />

        {vm.igAvailable && (
          <View style={styles.switchRow}>
            <Text style={styles.switchText}>Publicar también en Instagram</Text>
            <Switch value={vm.publishIg} onValueChange={vm.setPublishIg} trackColor={{ true: colors.brand }} />
          </View>
        )}

        {vm.missing.length > 0 && <Text style={styles.missingText}>Completá lo marcado en rojo.</Text>}

        <Button
          title={vm.busy ? 'Preparando fotos…' : `${vm.online ? 'Publicar' : 'Guardar para publicar'}${vm.price ? ` · C$${vm.price.toLocaleString('en-US')}` : ''}`}
          onPress={publish}
          loading={vm.busy}
          style={{ marginTop: 16 }}
        />
        {hasDraft && !vm.busy && <Button title="Descartar esta prenda" variant="secondary" icon="trash-outline" onPress={discard} style={{ marginTop: 10 }} />}
        <Text style={styles.footnote}>
          {vm.igAvailable
            ? 'Se crea la ficha en la web y el post en Instagram con estos mismos datos.'
            : 'Se crea la ficha en la web. Después podés compartirla en Instagram con el texto listo.'}
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 40 },
  select: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: 10, paddingHorizontal: 12, minHeight: 48 },
  selectText: { flex: 1, fontSize: 16, color: colors.ink },
  placeholder: { color: colors.muted },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.ink, borderRadius: 12, padding: 12, marginBottom: 12 },
  toastText: { color: colors.paper, flex: 1, fontSize: 14, lineHeight: 19 },
  offline: { backgroundColor: '#efe8dc', borderRadius: 10, padding: 10, marginBottom: 12, color: colors.ink },
  photoBox: {
    aspectRatio: 4 / 5,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.line,
    backgroundColor: colors.paper2,
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  photoBoxTitle: { ...type.title, textAlign: 'center' },
  photoBoxText: { color: colors.muted, textAlign: 'center', fontSize: 15, lineHeight: 21, marginBottom: 8 },
  preview: { width: '100%', aspectRatio: 4 / 5, borderRadius: 16, backgroundColor: colors.paper2 },
  coverTag: { position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.brand, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  coverTagText: { color: colors.brandInk, fontSize: 12, fontWeight: '700' },
  seeAll: { position: 'absolute', bottom: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(30,28,26,0.72)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  seeAllText: { color: colors.paper, fontSize: 13, fontWeight: '600' },
  thumbStar: { position: 'absolute', top: 4, left: 4 },
  strip: { gap: 8, paddingVertical: 10 },
  thumb: { width: 60, height: 75, borderRadius: 8, backgroundColor: colors.paper2 },
  thumbCover: { borderWidth: 2, borderColor: colors.ink },
  thumbLabel: { fontSize: 11, color: colors.muted, textAlign: 'center', marginTop: 2 },
  addThumb: { width: 60, height: 75, borderRadius: 8, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.muted, alignItems: 'center', justifyContent: 'center' },
  previewHint: { color: colors.muted, textAlign: 'center', fontSize: 12 },
  repeat: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, marginBottom: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  repeatText: { color: colors.brand, fontWeight: '600', fontSize: 15 },
  label: { ...type.label, marginTop: 20, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: 10 },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    padding: 12,
    fontSize: 16,
    color: colors.ink,
  },
  price: { fontSize: 24, fontWeight: '700', color: colors.ink, fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 20 },
  switchText: { fontSize: 16, color: colors.ink },
  missing: { borderColor: colors.danger, borderWidth: 2 },
  missingText: { color: colors.danger, marginTop: 12, textAlign: 'center' },
  footnote: { color: colors.muted, textAlign: 'center', fontSize: 13, marginTop: 10 },
});
