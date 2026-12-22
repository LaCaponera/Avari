// One garment: status, Instagram, sale. Ids from the URL (deep links
// included) are validated before any request is made.
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useState } from 'react';
import { api } from '../lib/api';
import { haptics } from '../lib/haptics';
import { copyCaption, shareToInstagram } from '../lib/instagramShare';
import { useSummary } from '../lib/summary';
import { isValidItemId } from './itemId';
import { useSync } from './SyncProvider';
import { useResource } from './useResource';
import { photoPart } from '../lib/photoPart';
import { createForm } from '../lib/form';
import { shrinkPhoto } from '../lib/shrinkPhoto';


export function useItemViewModel(id) {
  const valid = isValidItemId(id);
  const { summary, refresh: refreshSummary } = useSummary();
  const { perform, online } = useSync();
  const fetcher = useCallback((signal) => api.item(id, signal).then((r) => r.item), [id]);
  const resource = useResource(valid ? `item:${id}` : null, fetcher);
  const [busy, setBusy] = useState(null); // name of the running action
  const [shared, setShared] = useState(false);
  const item = resource.data;

  // Runs an action. Offline-capable actions are queued; the others need a connection.
  async function run(name, kind, payload, label, optimistic) {
    setBusy(name);
    try {
      const { queued, result } = await perform(kind, payload, label, { offlineAllowed: Boolean(optimistic) });
      if (queued) resource.patch(optimistic);
      else if (result?.item) resource.patch(() => result.item);
      refreshSummary();
      return { queued };
    } finally {
      setBusy(null);
    }
  }

  // Online-only calls (Instagram, delete): clearer to refuse than to queue.
  async function online_(name, call) {
    if (!online) throw new Error('Necesitás conexión para esto.');
    setBusy(name);
    try {
      const result = await call();
      if (result?.item) resource.patch(() => result.item);
      refreshSummary();
      return result;
    } finally {
      setBusy(null);
    }
  }

  const maxPhotos = summary?.maxPhotos || 6;
  const photos = item?.photos?.length ? item.photos : item ? [{ id: null, ...item.photo }] : [];

  // Uploads one by one: a dropped signal halfway keeps the ones already sent.
  async function uploadPhotos(list) {
    let item_ = null;
    for (const original of list) {
      const p = await shrinkPhoto(original); // ~300 KB instead of 3–5 MB
      const data = createForm();
      data.append('photo', photoPart(p.uri, 'prenda.jpg', p.mimeType));
      if (p.label) data.append('label', p.label);
      item_ = (await api.addPhoto(item.id, data)).item;
      resource.patch(() => item_);
    }
    haptics.success();
    return { item: item_ };
  }

  return {
    ...resource,
    photos,
    maxPhotos,
    roomForPhotos: Math.max(maxPhotos - photos.length, 0),
    conditions: summary?.conditions || [],
    addShots: (shots) => online_('photos', () => uploadPhotos(shots)),
    // Returns 'denied' when the gallery permission is off.
    addFromLibrary: async () => {
      const room = Math.max(maxPhotos - photos.length, 0);
      if (!room) return 'full';
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) return 'denied';
      const r = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.7,
        allowsMultipleSelection: room > 1,
        selectionLimit: room,
        orderedSelection: true,
        exif: false,
        preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      });
      if (r.canceled || !r.assets?.length) return 'cancelled';
      await online_('photos', () => uploadPhotos(r.assets.map((a) => ({ uri: a.uri, width: a.width, height: a.height, mimeType: a.mimeType }))));
      return 'ok';
    },
    removePhoto: (photoId) => online_('photos', () => api.removePhoto(item.id, photoId)),
    // Retake = upload the new one, give it the old one's place as cover if it
    // was the cover, then remove the old one. Old one stays if anything fails.
    replacePhoto: (old, shot, wasCover) =>
      online_('photos', async () => {
        const before = new Set(photos.map((p) => p.id));
        const small = await shrinkPhoto(shot);
        const data = createForm();
        data.append('photo', photoPart(small.uri, 'prenda.jpg', small.mimeType));
        if (old.label || shot.label) data.append('label', old.label || shot.label);
        let { item: next } = await api.addPhoto(item.id, data);
        const added = next.photos.find((p) => !before.has(p.id));
        if (added && wasCover) next = (await api.setCover(item.id, added.id)).item;
        if (old.id) next = (await api.removePhoto(item.id, old.id)).item;
        haptics.success();
        return { item: next };
      }),
    makeCover: (photoId) => online_('photos', () => api.setCover(item.id, photoId)),
    setCondition: (condition) =>
      run('condition', 'updateCondition', { itemId: item.id, condition }, `Estado de ${item.ref}`, (i) => ({
        ...i,
        condition: condition || null,
        conditionLabel: (summary?.conditions || []).find((c) => c.key === condition)?.label || null,
        queued: true,
      })),
    valid,
    item,
    busy,
    shared,
    online,
    igConfigured: Boolean(summary?.instagramConfigured),
    // finalPrice: what the customer actually paid (haggling).
    sell: (channel, finalPrice) =>
      run('sell', 'sell', { itemId: item.id, channel, finalPriceCordobas: finalPrice }, `Vender ${item.ref}`, (i) => ({
        ...i,
        status: 'sold',
        saleChannel: channel,
        soldPriceCordobas: finalPrice,
        queued: true,
      })),
    markAvailable: () =>
      run('available', 'markAvailable', { itemId: item.id }, `Reactivar ${item.ref}`, (i) => ({ ...i, status: 'available', saleChannel: null, soldPriceCordobas: null, queued: true })),
    // Offer: { percentOff } or { priceCordobas }, plus optional endsOn ('YYYY-MM-DD').
    setOffer: (offer) => {
      const price = offer.priceCordobas ?? Math.round(item.listPriceCordobas * (1 - offer.percentOff / 100));
      return run('offer', 'setOffer', { itemId: item.id, offer }, `Oferta ${item.ref}`, (i) => ({
        ...i,
        offerSettings: { priceCordobas: price, endsAt: offer.endsOn ? `${offer.endsOn}T23:59:59-06:00` : null, active: true },
        priceCordobas: price,
        priceLabel: `C$${price.toLocaleString('en-US')}`,
        queued: true,
      }));
    },
    clearOffer: () =>
      run('offer', 'clearOffer', { itemId: item.id }, `Quitar oferta ${item.ref}`, (i) => ({
        ...i,
        offerSettings: null,
        priceCordobas: i.listPriceCordobas,
        priceLabel: `C$${i.listPriceCordobas.toLocaleString('en-US')}`,
        queued: true,
      })),
    // Cost / bale / final price. null clears a value.
    setFinance: (fields, label = `Costo de ${item.ref}`) =>
      run('finance', 'itemFinance', { itemId: item.id, fields }, label, (i) => ({
        ...i,
        ...(fields.costCordobas !== undefined ? { costCordobas: fields.costCordobas } : {}),
        ...(fields.soldPriceCordobas !== undefined ? { soldPriceCordobas: fields.soldPriceCordobas } : {}),
        ...(fields.purchaseId !== undefined ? { purchase: fields.purchaseId ? { id: fields.purchaseId, name: fields.purchaseName || 'Paca' } : null } : {}),
        queued: true,
      })),
    updatePrice: (priceCordobas) =>
      run('price', 'updatePrice', { itemId: item.id, priceCordobas }, `Precio de ${item.ref}`, (i) => ({
        ...i,
        listPriceCordobas: priceCordobas,
        ...(i.offerSettings?.active ? {} : { priceCordobas, priceLabel: `C$${priceCordobas.toLocaleString('en-US')}` }),
        queued: true,
      })),
    remove: () => online_('delete', () => api.deleteItem(item.id).then(() => true)),
    publishInstagram: () => online_('publish', () => api.publishInstagram(item.id)),
    markSharedManually: () => online_('manual', () => api.markSharedManually(item.id)),
    shareToInstagram: async () => {
      setBusy('share');
      try {
        await shareToInstagram(item);
        setShared(true);
      } finally {
        setBusy(null);
      }
    },
    copyCaption: () => copyCaption(item),
  };
}
