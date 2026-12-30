// "Venta fuera de Avari": a sale made elsewhere, or a past period summed up
// ("en diciembre vendí C$8,000 en camisas y me costaron C$5,000"). It counts
// in Finanzas on its day, and from the capital's start its gross profit
// (what he got − what it cost) goes into the cash.
import { useState } from 'react';
import { parseAmount, todayYmd } from '../lib/money';
import { useSync } from './SyncProvider';

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function useOutsideSaleFormViewModel() {
  const { perform } = useSync();
  const [form, setForm] = useState({ description: '', amount: '', cost: '', soldOn: todayYmd() });
  const [missing, setMissing] = useState([]);
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: k === 'amount' || k === 'cost' ? String(v).replace(/\D/g, '') : v }));

  const amount = parseAmount(form.amount);
  const cost = form.cost === '' ? null : parseAmount(form.cost);
  const gross = amount ? amount - (cost ?? 0) : null;

  async function save() {
    const m = [];
    if (!form.description.trim()) m.push('description');
    if (!(amount > 0)) m.push('amount');
    if (!form.soldOn) m.push('soldOn');
    setMissing(m);
    if (m.length) return null;
    setBusy(true);
    try {
      const fields = { description: form.description.replace(/\s+/g, ' ').trim(), amountCordobas: amount, costCordobas: cost, soldOn: form.soldOn, clientRequestId: newId() };
      return await perform('createOutsideSale', { fields }, `Venta fuera: ${fields.description} C$${amount}`);
    } finally {
      setBusy(false);
    }
  }

  return { form, set, missing, busy, save, gross };
}
