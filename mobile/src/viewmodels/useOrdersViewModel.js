// Reservations from the website. Confirming means "I got the money": the
// garment becomes sold. Releasing puts it back on the website. Both work
// offline: they are queued and the card shows "pendiente de enviar".
import { useCallback, useState } from 'react';
import { api } from '../lib/api';
import { useSummary } from '../lib/summary';
import { useSync } from './SyncProvider';
import { useResource } from './useResource';

export const ORDER_FILTERS = [
  { key: 'pending', label: 'Pendientes' },
  { key: 'confirmed', label: 'Confirmados' },
  { key: 'cancelled', label: 'Cancelados' },
];
const POLL_MS = 15000;

export function useOrdersViewModel() {
  const { refresh: refreshSummary } = useSummary();
  const { perform, pending } = useSync();
  const [filter, setFilter] = useState('pending');
  const fetcher = useCallback((signal) => api.orders(filter, signal).then((r) => r.orders), [filter]);
  const resource = useResource(`orders:${filter}`, fetcher, { pollMs: POLL_MS });
  const [busyId, setBusyId] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const queuedIds = new Set(pending.filter((a) => a.kind === 'confirmOrder' || a.kind === 'cancelOrder').map((a) => a.payload.orderId));

  async function act(order, action, finalPrice) {
    setBusyId(order.id);
    try {
      const kind = action === 'confirm' ? 'confirmOrder' : 'cancelOrder';
      const label = `${action === 'confirm' ? 'Confirmar' : 'Liberar'} ${order.itemRef}`;
      const payload = action === 'confirm' ? { orderId: order.id, finalPriceCordobas: finalPrice } : { orderId: order.id };
      const { queued } = await perform(kind, payload, label);
      if (queued) {
        // Shown as done right away; the server gets it when the signal is back.
        resource.patch((list) => (list || []).map((o) => (o.id === order.id ? { ...o, status: action === 'confirm' ? 'confirmed' : 'cancelled', queued: true } : o)));
      } else {
        await Promise.all([resource.reload(), refreshSummary()]);
      }
      return { queued };
    } finally {
      setBusyId(null);
    }
  }

  async function refresh() {
    setRefreshing(true);
    await resource.reload();
    setRefreshing(false);
  }

  const orders = (resource.data || []).map((o) => ({ ...o, queued: o.queued || queuedIds.has(o.id) }));
  return {
    ...resource,
    orders: resource.data ? orders : null,
    filters: ORDER_FILTERS.map((f) => ({ ...f, selected: f.key === filter })),
    filter,
    setFilter,
    busyId,
    // finalPrice: what the customer actually paid (haggling); default = agreed price.
    confirm: (o, finalPrice) => act(o, 'confirm', finalPrice),
    cancel: (o) => act(o, 'cancel'),
    refreshing,
    refresh,
  };
}
