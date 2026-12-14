// "Nueva prenda": photos (guided camera or gallery), data typed once, one tap.
// Without signal the garment is saved in the outbox with its photo and
// published automatically when the phone reconnects. The draft id doubles as
// the server's clientRequestId, so a retried upload never creates two items.
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import { keepPhotoForLater } from '../data/actions';
import { openLocalStore } from '../data/localStore';
import { api, isNetworkError } from '../lib/api';
import { haptics } from '../lib/haptics';
import { parseAmount } from '../lib/money';
import { CONDITIONS } from '../lib/theme';
import { useSummary } from '../lib/summary';
import { usePurchasesViewModel } from './usePurchasesViewModel';
import { useSync } from './SyncProvider';
import { photoPart } from '../lib/photoPart';
import { createForm } from '../lib/form';

export const GARMENTS = ['Camisa', 'Camiseta', 'Blusa', 'Pantalón', 'Short', 'Vestido', 'Falda', 'Chaqueta', 'Sudadera', 'Zapatos'];
export const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const EMPTY = { garment: '', brand: '', size: '', color: '', category: '', priceCordobas: '', notes: '', condition: '' };
// What "Repetir última" copies: what usually repeats piece after piece.
const REPEATABLE = ['category', 'garment', 'brand', 'size', 'priceCordobas', 'condition'];
const LAST_KEY = 'lastDraft';
const newDraftId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function useNewItemViewModel() {
  const { summary, refresh } = useSummary();
  const { queue, online } = useSync();
  const [photos, setPhotos] = useState([]); // cover first: [{ uri, mimeType, label }]
  const [last, setLast] = useState(null); // the previous garment, for "Repetir última"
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
  const maxPhotos = summary?.maxPhotos || 6;

  // The previous garment's fields live in the encrypted local store.
  useEffect(() => {
    let live = true;
    openLocalStore()
      .then((store) => store.read(LAST_KEY))
      .then((saved) => live && saved && setLast(saved.data))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  function repeatLast() {
    if (!last) return;
    haptics.tap();
    setForm((f) => ({ ...f, ...Object.fromEntries(REPEATABLE.map((k) => [k, last.form[k] ?? ''])) }));
    if (last.costMode) setCostMode(last.costMode);
    if (last.costMode === 'bale' && last.purchaseId) setPurchaseId(last.purchaseId);
    if (last.costMode === 'piece' && last.cost) setCost(last.cost);
  }

  async function rememberLast() {
    const snapshot = { form: Object.fromEntries(REPEATABLE.map((k) => [k, form[k]])), costMode, purchaseId, cost };
    setLast(snapshot);
    try {
      (await openLocalStore()).write(LAST_KEY, snapshot);
    } catch {
      // only a convenience
    }
  }

  const addPhotos = (list) => setPhotos((p) => [...p, ...list].slice(0, maxPhotos));
  const removePhoto = (i) => setPhotos((p) => p.filter((_, k) => k !== i));
  const makeCover = (i) => setPhotos((p) => [p[i], ...p.filter((_, k) => k !== i)]);
  // A retaken photo keeps its place and its label (front stays front).
  const replacePhoto = (i, shot) => setPhotos((p) => p.map((old, k) => (k === i ? { ...shot, label: old.label ?? shot.label } : old)));

  const set = (name) => (value) => setForm((f) => ({ ...f, [name]: name === 'priceCordobas' ? value.replace(/\D/g, '') : value }));

  // From the phone's gallery (the camera has its own guided screen).
  // Returns 'denied' so the screen can explain how to enable the permission.
  async function pickFromLibrary() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return 'denied';
    const room = maxPhotos - photos.length;
    if (room <= 0) return 'full';
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
      allowsEditing: false,
      allowsMultipleSelection: room > 1,
      selectionLimit: room,
      orderedSelection: true,
      exif: false, // no GPS metadata (the server strips it too)
      // iPhone library photos may be HEIC, which the server cannot read: ask iOS for a JPEG.
      preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });
    if (!result.canceled && result.assets?.length) addPhotos(result.assets.map((a) => ({ uri: a.uri, mimeType: a.mimeType || 'image/jpeg', label: null })));
    return 'ok';
  }

  function validate() {
    const m = [];
    if (!photos.length) m.push('photo');
    if (!form.category) m.push('category');
    if (!form.garment.trim()) m.push('garment');
    if (!form.size.trim()) m.push('size');
    if (!(Number(form.priceCordobas) > 0)) m.push('priceCordobas');
    if (costMode === 'bale' && !purchaseId) m.push('purchaseId');
    setMissing(m);
    if (m.length) haptics.warning();
    return m.length === 0;
  }

  function reset() {
    setPhotos([]);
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
    if (!fields.condition) delete fields.condition;
    const [cover, ...extras] = photos;
    const extraLabels = extras.map((p) => p.label || '').join(',');
    if (costMode === 'piece' && parseAmount(cost) !== null) fields.costCordobas = String(parseAmount(cost));
    if (costMode === 'bale' && purchaseId) fields.purchaseId = purchaseId;
    const clientRequestId = draftId.current;
    let reason = online ? null : 'offline';
    try {
      if (online) {
        const data = createForm();
        data.append('photo', photoPart(cover.uri, 'prenda.jpg', cover.mimeType));
        extras.forEach((p, i) => data.append('photos', photoPart(p.uri, `prenda-${i + 2}.jpg`, p.mimeType)));
        if (extras.length) data.append('photoLabels', extraLabels);
        Object.entries(fields).forEach(([k, v]) => data.append(k, v));
        data.append('clientRequestId', clientRequestId);
        data.append('publishInstagram', String(igAvailable && publishIg));
        try {
          const { item } = await api.createItem(data);
          haptics.success();
          await rememberLast();
          reset();
          refresh();
          return { status: 'published', item };
        } catch (err) {
          if (!isNetworkError(err)) throw err; // a real error: the draft stays on screen
          reason = err.reason; // no answer: fall through and queue it
        }
      }
      // Camera files live in a cache the OS may clear: copy each one first.
      const kept = [];
      for (const [i, p] of photos.entries()) {
        kept.push({ path: await keepPhotoForLater(p.uri, i ? `${clientRequestId}-${i}` : clientRequestId), mimeType: p.mimeType, label: p.label || null });
      }
      await queue('createItem', { fields, photos: kept, clientRequestId }, `Publicar ${fields.garment} ${fields.brand}`.trim());
      haptics.success();
      await rememberLast();
      reset();
      return { status: 'queued', reason: reason || 'offline' };
    } finally {
      setBusy(false);
    }
  }

  return {
    photos,
    maxPhotos,
    addPhotos,
    removePhoto,
    makeCover,
    replacePhoto,
    pickFromLibrary,
    canRepeat: Boolean(last),
    repeatLast,
    conditions: summary?.conditions || CONDITIONS,
    form,
    set,
    missing,
    busy,
    online,
    categories: summary?.categories || [],
    igAvailable,
    publishIg,
    setPublishIg,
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
