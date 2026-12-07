// "Hoy": what needs the owner right now, on one screen. Reads the same
// cached data the other tabs use (reservations, the finance report), so it
// also works offline with the last saved copy.
import { useCallback, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { periodRange } from '../lib/money';
import { useSummary } from '../lib/summary';
import { useSync } from './SyncProvider';
import { useResource } from './useResource';

// Every reservation is a 24 h hold; flag the ones with under 6 h left.
const SOON_MS = 6 * 60 * 60 * 1000;
const POLL_MS = 30000;

export function useTodayViewModel(now = Date.now()) {
  const { summary, refresh: refreshSummary } = useSummary();
  const { pending, online } = useSync();
  const { logout } = useAuth();
  const today = useMemo(() => periodRange('today'), []);

  // Same cache key as the Pedidos tab: both screens share the saved copy.
  const ordersFetcher = useCallback((signal) => api.orders('pending', signal).then((r) => r.orders), []);
  const orders = useResource('orders:pending', ordersFetcher, { pollMs: POLL_MS });
  const financeFetcher = useCallback((signal) => api.finance(today, signal), [today]);
  const finance = useResource(`finance:${today.from}:${today.to}`, financeFetcher);
  const [refreshing, setRefreshing] = useState(false);

  const list = orders.data || [];
  const expiring = list.filter((o) => o.expiresAt && new Date(o.expiresAt).getTime() - now < SOON_MS);
  const report = finance.data;

  async function refresh() {
    setRefreshing(true);
    await Promise.all([orders.reload(), finance.reload(), refreshSummary()]);
    setRefreshing(false);
  }

  return {
    // The orders request decides the banner (it is the one that matters most).
    status: orders.status,
    error: orders.error,
    data: orders.data,
    savedAt: orders.savedAt,
    reload: refresh,
    loading: !orders.data && !report,
    online,
    pendingOrders: list.slice(0, 3),
    pendingCount: list.length,
    expiringCount: expiring.length,
    expiringIds: new Set(expiring.map((o) => o.id)),
    sales: report
      ? { count: report.totals.soldCount, revenue: report.totals.revenueCordobas, profit: report.totals.revenueCordobas - report.totals.costOfSalesCordobas, withoutCost: report.totals.soldWithoutCost }
      : null,
    missingCost: report?.missingCost?.count ?? null,
    available: summary?.items?.available ?? null,
    reserved: summary?.items?.reserved ?? null,
    outbox: pending.length,
    refreshing,
    refresh,
    // Explicit logout: token, cached data, outbox and key are destroyed.
    logout,
  };
}
