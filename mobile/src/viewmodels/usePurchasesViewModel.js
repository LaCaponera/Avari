// Bales (pacas): list with results, one bale in detail, and the form.
import { useCallback, useState } from 'react';
import { api } from '../lib/api';
import { parseAmount } from '../lib/money';
import { useSync } from './SyncProvider';
import { useResource } from './useResource';

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function usePurchasesViewModel() {
  const fetcher = useCallback((signal) => api.purchases(signal).then((r) => r.purchases), []);
  const resource = useResource('purchases', fetcher);
  const { pending } = useSync();
  // Bales created offline: shown as "pendiente"; garments can join them once synced.
  const queued = pending
    .filter((a) => a.kind === 'createPurchase')
    .map((a) => ({ id: `queued-${a.id}`, name: a.payload.fields.name, costCordobas: a.payload.fields.costCordobas, queued: true }));
  return { ...resource, purchases: resource.data, queued };
}

export function usePurchaseViewModel(id) {
  const valid = typeof id === 'string' && /^[1-9]\d{0,11}$/.test(id);
  const fetcher = useCallback((signal) => api.purchase(id, signal), [id]);
  const resource = useResource(valid ? `purchase:${id}` : null, fetcher);
  const { perform, online } = useSync();
  const [busy, setBusy] = useState(false);

  async function remove() {
    if (!online) throw new Error('Necesitás conexión para borrar una paca.');
    setBusy(true);
    try {
      await api.deletePurchase(id);
    } finally {
      setBusy(false);
    }
  }

  async function removeExpense(expense) {
    const { queued } = await perform('deleteExpense', { expenseId: expense.id }, `Borrar gasto ${expense.kind}`);
    resource.patch((d) => ({ ...d, expenses: d.expenses.filter((e) => e.id !== expense.id) }));
    if (!queued) resource.reload();
    return { queued };
  }

  return { ...resource, valid, detail: resource.data, busy, online, remove, removeExpense };
}

// New bale or edit. Without signal a NEW bale is queued (with a
// clientRequestId, so a retry never creates two); edits are queued too.
export function usePurchaseFormViewModel(existing) {
  const { perform } = useSync();
  const [form, setForm] = useState(() => ({
    name: existing?.name || '',
    supplier: existing?.supplier || '',
    costCordobas: existing ? String(existing.costCordobas) : '',
    pieceCount: existing?.pieceCount ? String(existing.pieceCount) : '',
    purchasedOn: existing?.purchasedOn || '',
    notes: existing?.notes || '',
  }));
  const [missing, setMissing] = useState([]);
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: k === 'costCordobas' || k === 'pieceCount' ? v.replace(/\D/g, '') : v }));

  async function save() {
    const m = [];
    if (!form.name.trim()) m.push('name');
    if (parseAmount(form.costCordobas) === null) m.push('costCordobas');
    setMissing(m);
    if (m.length) return null;
    const fields = {
      name: form.name.trim(),
      supplier: form.supplier.trim(),
      costCordobas: parseAmount(form.costCordobas),
      pieceCount: form.pieceCount ? Number(form.pieceCount) : null,
      notes: form.notes.trim(),
      ...(form.purchasedOn ? { purchasedOn: form.purchasedOn } : {}),
    };
    setBusy(true);
    try {
      if (existing) return await perform('updatePurchase', { purchaseId: existing.id, fields }, `Editar paca ${fields.name}`);
      return await perform('createPurchase', { fields: { ...fields, clientRequestId: newId() } }, `Nueva paca ${fields.name}`);
    } finally {
      setBusy(false);
    }
  }

  return { form, set, missing, busy, save };
}
