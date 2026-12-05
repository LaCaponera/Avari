// One garment: status, Instagram, sale. Ids from the URL (deep links
// included) are validated before any request is made.
import { useCallback, useState } from 'react';
import { api } from '../lib/api';
import { copyCaption, shareToInstagram } from '../lib/instagramShare';
import { useSummary } from '../lib/summary';
import { isValidItemId } from './itemId';
import { useSync } from './SyncProvider';
import { useResource } from './useResource';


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

  return {
    ...resource,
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
