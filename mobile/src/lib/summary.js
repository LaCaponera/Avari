import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { api } from './api';
import { useAuth } from './auth';

const SummaryContext = createContext(null);
const POLL_MS = 20000;

// Polls the overview (pending orders, counts) while the app is open so the
// Pedidos tab shows a badge as soon as a customer reserves on the website.
export function SummaryProvider({ children }) {
  const { token } = useAuth();
  const [summary, setSummary] = useState(null);
  const timer = useRef(null);

  const refresh = useCallback(async () => {
    try {
      setSummary(await api.summary());
    } catch {
      // Keep the last known value; screens show their own errors.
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
      timer.current = setInterval(refresh, POLL_MS);
    };
    const stop = () => clearInterval(timer.current);
    start();
    const sub = AppState.addEventListener('change', (s) => (s === 'active' ? start() : stop()));
    return () => {
      stop();
      sub.remove();
    };
  }, [refresh, token]);

  return <SummaryContext.Provider value={{ summary, refresh }}>{children}</SummaryContext.Provider>;
}

export function useSummary() {
  return useContext(SummaryContext);
}
