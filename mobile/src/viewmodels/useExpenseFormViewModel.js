// New expense: transport, washing, shipping… optionally of a bale.
import { useState } from 'react';
import { parseAmount } from '../lib/money';
import { useSync } from './SyncProvider';

export const EXPENSE_KINDS = [
  { key: 'transporte', label: 'Transporte' },
  { key: 'lavado', label: 'Lavado' },
  { key: 'envio', label: 'Envío' },
  { key: 'empaque', label: 'Empaque' },
  { key: 'publicidad', label: 'Publicidad' },
  { key: 'otro', label: 'Otro' },
];
export const EXPENSE_LABELS = Object.fromEntries(EXPENSE_KINDS.map((k) => [k.key, k.label]));

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function useExpenseFormViewModel(purchaseId) {
  const { perform } = useSync();
  const [form, setForm] = useState({ kind: '', amount: '', note: '', purchaseId: purchaseId || null });
  const [missing, setMissing] = useState([]);
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: k === 'amount' ? String(v).replace(/\D/g, '') : v }));

  async function save() {
    const m = [];
    if (!form.kind) m.push('kind');
    if (!(parseAmount(form.amount) > 0)) m.push('amount');
    setMissing(m);
    if (m.length) return null;
    setBusy(true);
    try {
      const fields = {
        kind: form.kind,
        amountCordobas: parseAmount(form.amount),
        note: form.note.trim(),
        purchaseId: form.purchaseId,
        clientRequestId: newId(),
      };
      return await perform('createExpense', { fields }, `Gasto ${EXPENSE_LABELS[form.kind]} C$${fields.amountCordobas}`);
    } finally {
      setBusy(false);
    }
  }

  return { form, set, missing, busy, save };
}
