// "Nueva prenda": the flow Daniel uses every day. One photo, the data typed
// once, one tap on Publicar. The same data feeds the website and Instagram.
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Button, Chip } from '../../components/ui';
import { api } from '../../lib/api';
import { useSummary } from '../../lib/summary';
import { colors } from '../../lib/theme';

const GARMENTS = ['Camisa', 'Camiseta', 'Blusa', 'Pantalón', 'Short', 'Vestido', 'Falda', 'Chaqueta', 'Sudadera', 'Zapatos'];
const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const EMPTY = { garment: '', brand: '', size: '', color: '', category: '', priceCordobas: '', notes: '' };

const newDraftId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export default function NewItemScreen() {
  const router = useRouter();
  const { summary, refresh } = useSummary();
  const categories = summary?.categories || [];
  const igAvailable = Boolean(summary?.instagramConfigured);

  const [photo, setPhoto] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [publishIg, setPublishIg] = useState(true);
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState([]);
  // Same id on every retry of this draft, so a timeout never creates two items.
  const draftId = useRef(newDraftId());

  const set = (name) => (value) => setForm((f) => ({ ...f, [name]: value }));

  async function pickPhoto(source) {
    const permission =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permiso necesario', 'Activá el acceso en Ajustes para agregar la foto de la prenda.');
      return;
    }
    const options = { mediaTypes: ['images'], quality: 0.7, allowsEditing: false };
    const result =
      source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (!result.canceled && result.assets?.[0]) setPhoto(result.assets[0]);
  }

  function validate() {
    const m = [];
    if (!photo) m.push('photo');
    if (!form.category) m.push('category');
    if (!form.garment.trim()) m.push('garment');
    if (!form.size.trim()) m.push('size');
    if (!(Number(form.priceCordobas) > 0)) m.push('priceCordobas');
    setMissing(m);
    return m.length === 0;
  }

  async function publish() {
    if (busy || !validate()) return;
    setBusy(true);
    const data = new FormData();
    data.append('photo', { uri: photo.uri, name: photo.fileName || 'prenda.jpg', type: photo.mimeType || 'image/jpeg' });
    Object.entries(form).forEach(([k, v]) => data.append(k, String(v).trim()));
    data.append('clientRequestId', draftId.current);
    data.append('publishInstagram', String(igAvailable && publishIg));

    try {
      const { item } = await api.createItem(data);
      setPhoto(null);
      setForm(EMPTY);
      setMissing([]);
      draftId.current = newDraftId();
      refresh();
      router.push({ pathname: '/item/[id]', params: { id: item.id, created: '1' } });
    } catch (e) {
      // The draft stays on screen; retrying reuses the same draft id.
      Alert.alert('No se pudo publicar', `${e.message}\n\nTus datos siguen aquí. Podés intentar de nuevo.`);
    } finally {
      setBusy(false);
    }
  }

  const err = (name) => missing.includes(name) && styles.missing;
  const price = Number(form.priceCordobas) || 0;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {photo ? (
          <Pressable onPress={() => pickPhoto('camera')} accessibilityLabel="Cambiar foto">
            <Image source={{ uri: photo.uri }} style={styles.preview} />
            <Text style={styles.previewHint}>Se recorta a 4:5 para la web e Instagram · Tocá para cambiarla</Text>
          </Pressable>
        ) : (
          <View style={[styles.photoBox, err('photo')]}>
            <Button title="Tomar foto" onPress={() => pickPhoto('camera')} />
            <Button title="Elegir de la galería" variant="secondary" onPress={() => pickPhoto('library')} />
          </View>
        )}
        {photo && (
          <Button title="Elegir otra de la galería" variant="secondary" onPress={() => pickPhoto('library')} style={{ marginTop: 8 }} />
        )}

        <Text style={styles.label}>Categoría</Text>
        <View style={[styles.chips, err('category')]}>
          {categories.map((c) => (
            <Chip key={c.key} label={c.label} selected={form.category === c.key} onPress={() => set('category')(c.key)} />
          ))}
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
          onChangeText={(v) => set('priceCordobas')(v.replace(/\D/g, ''))}
          maxLength={6}
        />

        <Text style={styles.label}>Detalles (opcional)</Text>
        <TextInput
          style={[styles.input, { minHeight: 70 }]}
          placeholder="Ej.: como nueva, tela suave"
          value={form.notes}
          onChangeText={set('notes')}
          multiline
          maxLength={500}
        />

        {igAvailable && (
          <View style={styles.switchRow}>
            <Text style={styles.switchText}>Publicar también en Instagram</Text>
            <Switch value={publishIg} onValueChange={setPublishIg} trackColor={{ true: colors.brand }} />
          </View>
        )}

        {missing.length > 0 && <Text style={styles.missingText}>Completá lo marcado en rojo.</Text>}

        <Button
          title={busy ? 'Publicando…' : price ? `Publicar · C$${price.toLocaleString('en-US')}` : 'Publicar'}
          onPress={publish}
          loading={busy}
          style={{ marginTop: 16 }}
        />
        <Text style={styles.footnote}>
          {igAvailable
            ? 'Se crea la ficha en la web y el post en Instagram con estos mismos datos.'
            : 'Se crea la ficha en la web. Después podés compartirla en Instagram con el texto listo.'}
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 40 },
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
