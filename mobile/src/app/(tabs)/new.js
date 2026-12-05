// "Nueva prenda". View only: the photo (camera), validation, publishing and
// the offline queue live in useNewItemViewModel.
import { useRouter } from 'expo-router';
import { Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Button, Chip } from '../../components/ui';
import { colors } from '../../lib/theme';
import { GARMENTS, SIZES, useNewItemViewModel } from '../../viewmodels/useNewItemViewModel';

export default function NewItemScreen() {
  const router = useRouter();
  const vm = useNewItemViewModel();
  const { width, height } = useWindowDimensions();
  const landscape = width > height;

  async function pick(source) {
    if ((await vm.pickPhoto(source)) === 'denied') {
      Alert.alert('Permiso necesario', 'Activá el acceso en Ajustes para agregar la foto de la prenda.');
    }
  }

  async function publish() {
    try {
      const r = await vm.publish();
      if (!r) return;
      if (r.status === 'queued') {
        Alert.alert('Guardada sin conexión', 'La prenda y su foto quedaron guardadas en el teléfono. Se publicará en la web sola cuando vuelva la señal.');
      } else {
        router.push({ pathname: '/item/[id]', params: { id: String(r.item.id), created: '1' } });
      }
    } catch (e) {
      Alert.alert('No se pudo publicar', `${e.message}\n\nTus datos siguen aquí. Podés intentar de nuevo.`);
    }
  }

  const err = (name) => vm.missing.includes(name) && styles.missing;
  // Landscape: keep the photo from filling the whole screen.
  const photoSize = landscape ? { width: Math.min(height * 0.6, 320), alignSelf: 'center' } : null;
  const { form, set } = vm;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <ScrollView contentContainerStyle={[styles.content, { maxWidth: 720, width: '100%', alignSelf: 'center' }]} keyboardShouldPersistTaps="handled">
        {!vm.online && <Text style={styles.offline}>Sin conexión: podés cargar la prenda igual y se publicará al volver la señal.</Text>}
        {vm.photo ? (
          <Pressable onPress={() => pick('camera')} accessibilityLabel="Cambiar foto">
            <Image source={{ uri: vm.photo.uri }} style={[styles.preview, photoSize]} />
            <Text style={styles.previewHint}>Se recorta a 4:5 para la web e Instagram · Tocá para cambiarla</Text>
          </Pressable>
        ) : (
          <View style={[styles.photoBox, photoSize, err('photo')]}>
            <Button title="Tomar foto" onPress={() => pick('camera')} />
            <Button title="Elegir de la galería" variant="secondary" onPress={() => pick('library')} />
          </View>
        )}
        {vm.photo && <Button title="Elegir otra de la galería" variant="secondary" onPress={() => pick('library')} style={{ marginTop: 8 }} />}

        <Text style={styles.label}>Categoría</Text>
        <View style={[styles.chips, err('category')]}>
          {vm.categories.map((c) => (
            <Chip key={c.key} label={c.label} selected={form.category === c.key} onPress={() => set('category')(c.key)} />
          ))}
          {!vm.categories.length && <Text style={styles.footnote}>Conectate una vez para cargar las categorías.</Text>}
        </View>

        <Text style={styles.label}>Prenda</Text>
        <View style={styles.chips}>
          {GARMENTS.map((g) => (
            <Chip key={g} label={g} selected={form.garment === g} onPress={() => set('garment')(g)} />
          ))}
        </View>
        <TextInput style={[styles.input, err('garment')]} placeholder="Otra (ej.: Overol)" value={form.garment} onChangeText={set('garment')} maxLength={40} />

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
            <TextInput style={styles.input} placeholder="Adidas" value={form.brand} onChangeText={set('brand')} maxLength={40} />
          </View>
          <View style={styles.half}>
            <Text style={styles.label}>Color</Text>
            <TextInput style={styles.input} placeholder="Azul" value={form.color} onChangeText={set('color')} maxLength={30} />
          </View>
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
        <TextInput style={[styles.input, { minHeight: 70 }]} placeholder="Ej.: como nueva, tela suave" value={form.notes} onChangeText={set('notes')} multiline maxLength={500} />

        {vm.igAvailable && (
          <View style={styles.switchRow}>
            <Text style={styles.switchText}>Publicar también en Instagram</Text>
            <Switch value={vm.publishIg} onValueChange={vm.setPublishIg} trackColor={{ true: colors.brand }} />
          </View>
        )}

        {vm.missing.length > 0 && <Text style={styles.missingText}>Completá lo marcado en rojo.</Text>}

        <Button
          title={vm.busy ? 'Publicando…' : `${vm.online ? 'Publicar' : 'Guardar para publicar'}${vm.price ? ` · C$${vm.price.toLocaleString('en-US')}` : ''}`}
          onPress={publish}
          loading={vm.busy}
          style={{ marginTop: 16 }}
        />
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
  offline: { backgroundColor: '#efe8dc', borderRadius: 10, padding: 10, marginBottom: 12, color: colors.ink },
  photoBox: {
    aspectRatio: 4 / 5,
    borderRadius: 16,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.line,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  preview: { width: '100%', aspectRatio: 4 / 5, borderRadius: 16, backgroundColor: colors.line },
  previewHint: { color: colors.muted, textAlign: 'center', fontSize: 12, marginTop: 6 },
  label: { fontWeight: '600', color: colors.ink, marginTop: 16, marginBottom: 8, fontSize: 15 },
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
  price: { fontSize: 22, fontWeight: '700', color: colors.accent },
  row: { flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 20 },
  switchText: { fontSize: 16, color: colors.ink },
  missing: { borderColor: colors.danger, borderWidth: 2 },
  missingText: { color: colors.danger, marginTop: 12, textAlign: 'center' },
  footnote: { color: colors.muted, textAlign: 'center', fontSize: 13, marginTop: 10 },
});
