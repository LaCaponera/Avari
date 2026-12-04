// Overview used across tabs: pending orders badge, counts, categories, and
// whether Instagram publishing is configured. Cached (encrypted) so the
// "Nueva prenda" form still has its categories without connection.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { openLocalStore } from '../data/localStore';
import { useSync } from '../viewmodels/SyncProvider';
import { api } from './api';
import { useAuth } from './auth';

const SummaryContext = createContext(null);
const POLL_MS = 20000;

export function SummaryProvider({ children }) {
  const { token } = useAuth();
  const { online, revision } = useSync();
  const [summary, setSummary] = useState(null);
  const timer = useRef(null);

  const refresh = useCallback(async () => {
    const store = await openLocalStore();
    try {
      const fresh = await api.summary();
      setSummary(fresh);
      store.write('summary', fresh);
    } catch {
      const saved = await store.read('summary');
      if (saved) setSummary((s) => s || saved.data);
    }
  }, []);

  useEffect(() => {
    if (!token) {
      setSummary(null);
      return undefined;
    }
    const start = () => {
      refresh();
      clearInterval(timer.current);
      if (online) timer.current = setInterval(refresh, POLL_MS);
    };
    const stop = () => clearInterval(timer.current);
    start();
    // Backgrounded: stop polling (battery, data). Foreground: refresh at once.
    const sub = AppState.addEventListener('change', (s) => (s === 'active' ? start() : stop()));
    return () => {
      stop();
      sub.remove();
    };
  }, [refresh, token, online, revision]);

  return <SummaryContext.Provider value={{ summary, refresh }}>{children}</SummaryContext.Provider>;
}

export function useSummary() {
  return useContext(SummaryContext);
}
