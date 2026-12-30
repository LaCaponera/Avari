// "Capital": the store's cash and savings, cached for offline use. The server
// works it out from what is already recorded (sales, bales, costs, expenses,
// outside sales) plus the moves he makes by hand.
import { useCallback, useState } from 'react';
import { api } from '../lib/api';
import { parseAmount, todayYmd } from '../lib/money';
import { useSync } from './SyncProvider';
import { useResource } from './useResource';

export const MOVE_KINDS = {
  start: { title: 'Mi capital hoy', amountLabel: '¿Cuánta plata tenés hoy para el negocio? (C$)', button: 'Empezar', icon: 'flag-outline' },
  in: { title: 'Puse plata', amountLabel: '¿Cuánto pusiste? (C$)', button: 'Guardar', icon: 'add-circle-outline' },
  out: { title: 'Saqué para mí', amountLabel: '¿Cuánto sacaste? (C$)', button: 'Guardar', icon: 'remove-circle-outline' },
  save: { title: 'Pasar al ahorro', amountLabel: '¿Cuánto guardaste? (C$)', button: 'Guardar', icon: 'lock-closed-outline' },
  unsave: { title: 'Sacar del ahorro', amountLabel: '¿Cuánto sacaste del ahorro? (C$)', button: 'Guardar', icon: 'lock-open-outline' },
  count: { title: 'Conté la caja', amountLabel: '¿Cuánta plata hay ahora? (C$)', button: 'Ajustar', icon: 'calculator-outline' },
};

export function useCapitalViewModel() {
  const fetcher = useCallback((signal) => api.capital(signal), []);
  const resource = useResource('capital', fetcher);
  const { pending, perform } = useSync();
  const waiting = pending.filter((a) => ['capitalMove', 'createOutsideSale', 'createExpense', 'createPurchase', 'sell', 'confirmOrder'].includes(a.kind)).length;

  async function undo(moveId) {
    await perform('undoCapitalMove', { moveId }, 'Deshacer movimiento', { offlineAllowed: false });
    resource.reload();
  }

  return { ...resource, capital: resource.data, waiting, undo };
}

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function useCapitalMoveViewModel(kind) {
  const { perform } = useSync();
  const [form, setForm] = useState({ amount: '', saved: '', note: '', movedOn: todayYmd() });
  const [missing, setMissing] = useState([]);
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: k === 'amount' || k === 'saved' ? String(v).replace(/\D/g, '') : v }));

  async function save() {
    const amount = parseAmount(form.amount);
    const m = [];
    if (amount === null || (amount === 0 && !['start', 'count'].includes(kind))) m.push('amount');
    if (!form.movedOn) m.push('movedOn');
    setMissing(m);
    if (m.length) return null;
    setBusy(true);
    try {
      const fields = { kind, amountCordobas: amount, note: form.note.trim(), clientRequestId: newId() };
      if (kind !== 'count') fields.movedOn = form.movedOn;
      if (kind === 'start') fields.savedCordobas = parseAmount(form.saved) ?? 0;
      // Counting compares with the cash as the server has it right now: online only.
      return await perform('capitalMove', { fields }, `${MOVE_KINDS[kind].title} C$${amount}`, { offlineAllowed: kind !== 'count' && kind !== 'start' });
    } finally {
      setBusy(false);
    }
  }

  return { form, set, missing, busy, save };
}
