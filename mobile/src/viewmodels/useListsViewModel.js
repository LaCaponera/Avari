// "Mis listas": the owner's own options for the garment form. Changes need a
// connection (they are instant on the server and the form picks them up from
// the summary, which keeps a copy for offline use).
import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { haptics } from '../lib/haptics';
import { useSummary } from '../lib/summary';
import { useSync } from './SyncProvider';

export const LIST_TABS = [
  { key: 'category', title: 'Categorías', one: 'categoría', hint: 'Las ve el cliente en la web para filtrar el catálogo.' },
  { key: 'garment', title: 'Prendas', one: 'prenda', hint: 'Las primeras 12 salen como botones en Nueva; el resto en «Más…».' },
  { key: 'brand', title: 'Marcas', one: 'marca', hint: 'La predeterminada sale ya elegida en cada prenda nueva.' },
  { key: 'color', title: 'Colores', one: 'color', hint: 'Lo que escribas nuevo al publicar también se guarda acá.' },
];

export function useListsViewModel() {
  const { online } = useSync();
  const { refresh: refreshSummary } = useSummary();
  const [lists, setLists] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null); // the option id (or 'add') being saved

  const load = useCallback(async () => {
    try {
      setError(null);
      setLists((await api.lists()).lists);
    } catch (e) {
      setError(e.message);
    }
  }, []);
  useEffect(() => {
    if (online) load();
  }, [online, load]);

  async function run(key, call) {
    if (!online) throw new Error('Necesitás conexión para cambiar tus listas.');
    setBusy(key);
    try {
      const res = await call();
      setLists(res.lists);
      haptics.tap();
      refreshSummary(); // the "Nueva" form sees it right away
      return res;
    } finally {
      setBusy(null);
    }
  }

  return {
    online,
    lists,
    error,
    busy,
    reload: load,
    add: (list, label) => run('add', () => api.addListOption(list, label)),
    rename: (list, id, label) => run(id, () => api.updateListOption(list, id, { label })),
    makeDefault: (list, id, on) => run(id, () => api.updateListOption(list, id, { isDefault: on })),
    hide: (list, id) => run(id, () => api.updateListOption(list, id, { archived: true })),
    restore: (list, id) => run(id, () => api.updateListOption(list, id, { archived: false })),
    move: (list, id, move) => run(id, () => api.updateListOption(list, id, { move })),
  };
}
