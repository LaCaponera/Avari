// Inventory list, filters, and selection mode for bulk offers.
import { useCallback, useState } from 'react';
import { api } from '../lib/api';
import { haptics } from '../lib/haptics';
import { offerEndDay } from '../lib/money';
import { useSummary } from '../lib/summary';
import { useSync } from './SyncProvider';
import { useResource } from './useResource';

export const INVENTORY_FILTERS = [
  { key: 'available', label: 'Disponibles' },
  { key: 'reserved', label: 'Apartadas' },
  { key: 'sold', label: 'Vendidas' },
  { key: '', label: 'Todas' },
];

export function useInventoryViewModel() {
  const { summary, refresh: refreshSummary } = useSummary();
  const { pending, perform } = useSync();
  const [selected, setSelected] = useState(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [filter, setFilter] = useState('available');
  const changeFilter = (f) => {
    setSelected(new Set());
    setFilter(f);
  };
  const fetcher = useCallback((signal) => api.items(filter, signal).then((r) => r.items), [filter]);
  const resource = useResource(`items:${filter || 'all'}`, fetcher);
  const [refreshing, setRefreshing] = useState(false);

  async function refresh() {
    setRefreshing(true);
    await Promise.all([resource.reload(), refreshSummary()]);
    setRefreshing(false);
  }

  const filters = INVENTORY_FILTERS.map((f) => ({
    ...f,
    label: f.key && summary ? `${f.label} (${summary.items[f.key]})` : f.label,
    selected: f.key === filter,
  }));

  // Garments with a change still waiting in the outbox get a "pendiente" tag.
  const queued = new Set(pending.map((a) => a.payload?.itemId).filter(Boolean));
  const items = resource.data ? resource.data.map((i) => (queued.has(i.id) ? { ...i, queued: true } : i)) : null;
  const waitingNew = pending.filter((a) => a.kind === 'createItem').length;

  // Selection: only available garments, without changes waiting to be sent, can go on offer.
  const selectable = (i) => i.status === 'available' && !i.queued;
  function toggle(item) {
    if (!selectable(item)) return;
    haptics.tap();
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(item.id)) next.delete(item.id);
      else next.add(item.id);
      return next;
    });
  }

  // Same offer on every selected garment. Each one is its own queued action,
  // so a garment changed meanwhile from somewhere else fails alone.
  async function bulkOffer(percentOff, days) {
    const chosen = (items || []).filter((i) => selected.has(i.id));
    const endsOn = offerEndDay(days);
    const offer = { percentOff, ...(endsOn ? { endsOn } : {}) };
    setBulkBusy(true);
    let queued = 0;
    const failed = [];
    try {
      for (const item of chosen) {
        try {
          const r = await perform('setOffer', { itemId: item.id, offer }, `Oferta ${item.ref}`);
          if (r.queued) queued += 1;
        } catch (e) {
          failed.push(`${item.ref}: ${e.message}`);
        }
      }
      if (!failed.length) haptics.success();
      setSelected(new Set());
      await Promise.all([resource.reload(), refreshSummary()]);
      return { done: chosen.length - failed.length, queued, failed };
    } finally {
      setBulkBusy(false);
    }
  }

  return {
    ...resource,
    items,
    waitingNew,
    filters,
    filter,
    setFilter: changeFilter,
    refreshing,
    refresh,
    selecting: selected.size > 0,
    selected,
    selectable,
    toggle,
    selectAll: () => setSelected(new Set((items || []).filter(selectable).map((i) => i.id))),
    clearSelection: () => setSelected(new Set()),
    bulkOffer,
    bulkBusy,
  };
}
