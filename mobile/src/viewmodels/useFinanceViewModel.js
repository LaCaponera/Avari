// "Finanzas" tab: the report for a period, cached for offline use.
import { useCallback, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { PERIODS, periodRange } from '../lib/money';
import { useSync } from './SyncProvider';
import { useResource } from './useResource';

export function useFinanceViewModel() {
  const [periodKey, setPeriodKey] = useState('month');
  const range = useMemo(() => periodRange(periodKey), [periodKey]);
  const fetcher = useCallback((signal) => api.finance(range, signal), [range]);
  const resource = useResource(`finance:${range.from}:${range.to}`, fetcher);
  // Website traffic for the same period ("Sitio web" card), also cached offline.
  const trafficFetcher = useCallback((signal) => api.traffic(range, signal), [range]);
  const traffic = useResource(`traffic:${range.from}:${range.to}`, trafficFetcher);
  // The capital card and the period's sales outside Avari, also cached offline.
  const capitalFetcher = useCallback((signal) => api.capital(signal), []);
  const capital = useResource('capital', capitalFetcher);
  const outsideFetcher = useCallback((signal) => api.outsideSales(range, signal), [range]);
  const outside = useResource(`outside:${range.from}:${range.to}`, outsideFetcher);
  const { pending, perform } = useSync();
  const [refreshing, setRefreshing] = useState(false);
  const report = resource.data;

  async function refresh() {
    setRefreshing(true);
    await Promise.all([resource.reload(), traffic.reload(), capital.reload(), outside.reload()]);
    setRefreshing(false);
  }

  // Money changes still in the outbox: the report does not include them yet.
  const waiting = pending.filter((a) => ['createPurchase', 'createExpense', 'itemFinance', 'sell', 'confirmOrder', 'deleteExpense', 'createOutsideSale', 'capitalMove'].includes(a.kind)).length;

  return {
    ...resource,
    report,
    traffic: traffic.data,
    capital: capital.data,
    outsideSales: outside.data?.sales || [],
    deleteOutsideSale: async (id) => {
      await perform('deleteOutsideSale', { saleId: id }, 'Borrar venta fuera', { offlineAllowed: false });
      await Promise.all([resource.reload(), outside.reload(), capital.reload()]);
    },
    periods: PERIODS.map((p) => ({ ...p, selected: p.key === periodKey })),
    setPeriod: setPeriodKey,
    range,
    waiting,
    refreshing,
    refresh,
    profitPositive: report ? report.totals.profitCordobas >= 0 : true,
  };
}
