import { useCallback, useState } from 'react';
import { api } from '../lib/api';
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
  const { pending } = useSync();
  const [filter, setFilter] = useState('available');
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

  return { ...resource, items, waitingNew, filters, setFilter, refreshing, refresh };
}
