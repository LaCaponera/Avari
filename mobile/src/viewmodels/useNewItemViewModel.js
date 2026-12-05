// "Nueva prenda": photo (camera = the hardware API), data typed once, one tap.
// Without signal the garment is saved in the outbox with its photo and
// published automatically when the phone reconnects. The draft id doubles as
// the server's clientRequestId, so a retried upload never creates two items.
import * as ImagePicker from 'expo-image-picker';
import { useRef, useState } from 'react';
import { keepPhotoForLater } from '../data/actions';
import { api, isNetworkError } from '../lib/api';
import { parseAmount } from '../lib/money';
import { useSummary } from '../lib/summary';
import { usePurchasesViewModel } from './usePurchasesViewModel';
import { useSync } from './SyncProvider';

export const GARMENTS = ['Camisa', 'Camiseta', 'Blusa', 'Pantalón', 'Short', 'Vestido', 'Falda', 'Chaqueta', 'Sudadera', 'Zapatos'];
export const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const EMPTY = { garment: '', brand: '', size: '', color: '', category: '', priceCordobas: '', notes: '' };
const newDraftId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function useNewItemViewModel() {
  const { summary, refresh } = useSummary();
  const { queue, online } = useSync();
  const [photo, setPhoto] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [publishIg, setPublishIg] = useState(true);
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState([]);
  const draftId = useRef(newDraftId());
  // Cost: by the piece, from a bale, or "later". The mode and the bale are kept
  // between garments, because a bale is usually uploaded piece after piece.
  const [costMode, setCostMode] = useState('piece');
  const [cost, setCost] = useState('');
  const [purchaseId, setPurchaseId] = useState(null);
  const { purchases } = usePurchasesViewModel();
  const igAvailable = Boolean(summary?.instagramConfigured) && online;

  const set = (name) => (value) => setForm((f) => ({ ...f, [name]: name === 'priceCordobas' ? value.replace(/\D/g, '') : value }));

  // Returns 'denied' so the screen can explain how to enable the permission.
  async function pickPhoto(source) {
    const permission = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return 'denied';
    const options = {
      mediaTypes: ['images'],
      quality: 0.7,
      allowsEditing: false,
      exif: false, // no GPS metadata (the server strips it too)
      // iPhone library photos may be HEIC, which the server cannot read: ask iOS for a JPEG.
      preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    };
    const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    if (!result.canceled && result.assets?.[0]) setPhoto(result.assets[0]);
    return 'ok';
  }

  function validate() {
    const m = [];
    if (!photo) m.push('photo');
    if (!form.category) m.push('category');
    if (!form.garment.trim()) m.push('garment');
    if (!form.size.trim()) m.push('size');
    if (!(Number(form.priceCordobas) > 0)) m.push('priceCordobas');
    if (costMode === 'bale' && !purchaseId) m.push('purchaseId');
    setMissing(m);
    return m.length === 0;
  }

  function reset() {
    setPhoto(null);
    setForm(EMPTY);
    setMissing([]);
    setCost('');
    draftId.current = newDraftId();
  }

  // → { status: 'published', item } | { status: 'queued' } | null (form incomplete)
  async function publish() {
    if (busy || !validate()) return null;
    setBusy(true);
    const fields = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, String(v).trim()]));
    if (costMode === 'piece' && parseAmount(cost) !== null) fields.costCordobas = String(parseAmount(cost));
    if (costMode === 'bale' && purchaseId) fields.purchaseId = purchaseId;
    const clientRequestId = draftId.current;
    try {
      if (online) {
        const data = new FormData();
        data.append('photo', { uri: photo.uri, name: photo.fileName || 'prenda.jpg', type: photo.mimeType || 'image/jpeg' });
        Object.entries(fields).forEach(([k, v]) => data.append(k, v));
        data.append('clientRequestId', clientRequestId);
        data.append('publishInstagram', String(igAvailable && publishIg));
        try {
          const { item } = await api.createItem(data);
          reset();
          refresh();
          return { status: 'published', item };
        } catch (err) {
          if (!isNetworkError(err)) throw err; // a real error: the draft stays on screen
          // the signal dropped mid-upload: fall through and queue it
        }
      }
      const photoPath = await keepPhotoForLater(photo.uri, clientRequestId);
      await queue('createItem', { fields, photoPath, mimeType: photo.mimeType, clientRequestId }, `Publicar ${fields.garment} ${fields.brand}`.trim());
      reset();
      return { status: 'queued' };
    } finally {
      setBusy(false);
    }
  }

  return {
    photo,
    form,
    set,
    missing,
    busy,
    online,
    categories: summary?.categories || [],
    igAvailable,
    publishIg,
    setPublishIg,
    pickPhoto,
    publish,
    price: Number(form.priceCordobas) || 0,
    costMode,
    setCostMode,
    cost,
    setCost: (v) => setCost(String(v).replace(/\D/g, '')),
    purchaseId,
    setPurchaseId,
    purchases: purchases || [],
    // Margin preview while typing: "te deja C$230 (66%)".
    margin: costMode === 'piece' && parseAmount(cost) !== null && Number(form.priceCordobas) > 0 ? Number(form.priceCordobas) - parseAmount(cost) : null,
  };
}
