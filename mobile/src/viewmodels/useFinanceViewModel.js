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
  const { pending } = useSync();
  const [refreshing, setRefreshing] = useState(false);
  const report = resource.data;

  async function refresh() {
    setRefreshing(true);
    await Promise.all([resource.reload(), traffic.reload()]);
    setRefreshing(false);
  }

  // Money changes still in the outbox: the report does not include them yet.
  const waiting = pending.filter((a) => ['createPurchase', 'createExpense', 'itemFinance', 'sell', 'confirmOrder', 'deleteExpense'].includes(a.kind)).length;

  return {
    ...resource,
    report,
    traffic: traffic.data,
    periods: PERIODS.map((p) => ({ ...p, selected: p.key === periodKey })),
    setPeriod: setPeriodKey,
    range,
    waiting,
    refreshing,
    refresh,
    profitPositive: report ? report.totals.profitCordobas >= 0 : true,
  };
}
