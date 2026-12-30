// "Nueva prenda": photos (guided camera or gallery), data typed once, one tap.
// Publishing never makes the owner wait: the garment goes straight to the
// upload queue (the outbox) with its photos, the form clears for the next
// piece, and the queue uploads in the background, one garment after another.
// Without signal it simply waits there until the phone reconnects. The draft
// id doubles as the server's clientRequestId, so a retried upload never
// creates two items. Photos are shrunk on the phone as soon as they are added
// (lib/shrinkPhoto): about 300 KB each instead of 3–5 MB.
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import { keepPhotoForLater } from '../data/actions';
import { api } from '../lib/api';
import { openLocalStore } from '../data/localStore';
import { haptics } from '../lib/haptics';
import { parseAmount } from '../lib/money';
import { CONDITIONS } from '../lib/theme';
import { useSummary } from '../lib/summary';
import { usePurchasesViewModel } from './usePurchasesViewModel';
import { useSync } from './SyncProvider';
import { shrinkPhoto } from '../lib/shrinkPhoto';

// Until the first summary arrives (the owner's own lists replace these).
export const GARMENTS = ['Camisa', 'Camiseta', 'Blusa', 'Pantalón', 'Short', 'Vestido', 'Falda', 'Chaqueta', 'Sudadera', 'Zapatos'];
export const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const EMPTY = { garment: '', brand: '', size: '', color: '', category: '', priceCordobas: '', notes: '', condition: '' };
// What "Repetir última" copies: what usually repeats piece after piece.
const REPEATABLE = ['category', 'garment', 'brand', 'size', 'priceCordobas', 'condition'];
const LAST_KEY = 'lastDraft';
const newDraftId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function useNewItemViewModel() {
  const { summary, refresh } = useSummary();
  const { queue, online, flush } = useSync();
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

  // His lists ("Mis listas"): what the form offers, and the default of each
  // one, which comes already chosen in every new garment.
  const lists = summary?.lists;
  const options = {
    category: (lists?.category || (summary?.categories || []).map((c) => ({ id: c.key, label: c.label, isDefault: false }))),
    garment: lists?.garment || GARMENTS.map((g) => ({ id: g, label: g, isDefault: false })),
    brand: lists?.brand || [],
    color: lists?.color || [],
  };
  const defaultsApplied = useRef(false);
  useEffect(() => {
    if (!lists || defaultsApplied.current) return;
    defaultsApplied.current = true;
    const pick = (list) => list.find((o) => o.isDefault);
    setForm((f) => ({
      ...f,
      category: f.category || pick(lists.category)?.id || '',
      garment: f.garment || pick(lists.garment)?.label || '',
      brand: f.brand || pick(lists.brand)?.label || '',
      color: f.color || pick(lists.color)?.label || '',
    }));
  }, [lists, form]);

  // "＋ Agregar" in a picker: chosen at once; saved to his list when online
  // (offline it joins the list when the garment is published).
  async function addOption(list, label) {
    if (list !== 'category') setForm((f) => ({ ...f, [list]: label }));
    if (!online) {
      if (list === 'category') throw new Error('Para crear una categoría nueva necesitás conexión.');
      return;
    }
    const { id } = await api.addListOption(list, label);
    if (list === 'category') setForm((f) => ({ ...f, category: id }));
    refresh();
  }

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

  // Shrinking runs in the background so the photo shows at once; publish()
  // waits for any that are still being shrunk.
  const shrinking = useRef(new Map()); // original uri → Promise<smaller photo>
  function shrinkLater(photo) {
    if (photo.shrunk || shrinking.current.has(photo.uri)) return;
    const job = shrinkPhoto(photo);
    shrinking.current.set(photo.uri, job);
    job.then((small) => {
      shrinking.current.delete(photo.uri);
      setPhotos((p) => p.map((x) => (x.uri === photo.uri ? { ...small, label: x.label } : x)));
    });
  }
  const ready = (p) => (p.shrunk ? p : (shrinking.current.get(p.uri) || shrinkPhoto(p)).then((small) => ({ ...small, label: p.label })));

  const addPhotos = (list) => {
    const room = Math.max(maxPhotos - photos.length, 0);
    list.slice(0, room).forEach(shrinkLater);
    setPhotos((p) => [...p, ...list].slice(0, maxPhotos));
  };
  const removePhoto = (i) => setPhotos((p) => p.filter((_, k) => k !== i));
  const makeCover = (i) => setPhotos((p) => [p[i], ...p.filter((_, k) => k !== i)]);
  // A retaken photo keeps its place and its label (front stays front).
  const replacePhoto = (i, shot) => {
    shrinkLater(shot);
    setPhotos((p) => p.map((old, k) => (k === i ? { ...shot, label: old.label ?? shot.label } : old)));
  };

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
    if (!result.canceled && result.assets?.length) addPhotos(result.assets.map((a) => ({ uri: a.uri, width: a.width, height: a.height, mimeType: a.mimeType || 'image/jpeg', label: null })));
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
    defaultsApplied.current = false; // the next garment starts with the defaults again
    setMissing([]);
    setCost('');
    draftId.current = newDraftId();
  }

  // → { status: 'queued', label } | null (form incomplete). Never waits for
  // the upload: the queue sends it in the background (see SyncProvider).
  async function publish() {
    if (busy || !validate()) return null;
    setBusy(true);
    const fields = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, String(v).trim()]));
    if (!fields.condition) delete fields.condition;
    if (costMode === 'piece' && parseAmount(cost) !== null) fields.costCordobas = String(parseAmount(cost));
    if (costMode === 'bale' && purchaseId) fields.purchaseId = purchaseId;
    const clientRequestId = draftId.current;
    const label = `Publicar ${fields.garment} ${fields.brand}`.trim();
    try {
      const small = await Promise.all(photos.map(ready));
      // Camera files live in a cache the OS may clear: copy each one first.
      const kept = [];
      for (const [i, p] of small.entries()) {
        kept.push({ path: await keepPhotoForLater(p.uri, i ? `${clientRequestId}-${i}` : clientRequestId), mimeType: p.mimeType, label: p.label || null });
      }
      // Instagram only while the owner is watching: if the upload waits for a
      // signal for more than a few minutes, it is published without the post.
      const instagramUntil = igAvailable && publishIg ? Date.now() + 10 * 60 * 1000 : null;
      await queue('createItem', { fields, photos: kept, clientRequestId, instagramUntil, title: [fields.garment, fields.brand].filter(Boolean).join(' '), price: fields.priceCordobas }, label);
      haptics.success();
      await rememberLast();
      reset();
      refresh();
      flush(); // not awaited: the owner keeps photographing the next piece
      return { status: 'queued', label, online };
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
    options,
    addOption,
    igAvailable,
    publishIg,
    setPublishIg,
    publish,
    reset,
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
