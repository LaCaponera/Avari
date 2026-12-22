// App-wide offline/sync state: whether we are online, how many actions wait
// in the outbox, and perform() — the single way screens change data.
//
// perform() tries the server first. If there is no connection it stores the
// action in the encrypted outbox and returns { queued: true }; the action is
// sent automatically when the phone reconnects, when the app comes back to
// the foreground, and every 30 s while something waits (the phone can be
// online while the server is not: it must not wait for a reconnect event).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { Alert } from '../lib/alert';
import { execute } from '../data/actions';
import { openLocalStore } from '../data/localStore';
import { onConnectivityChange, useOnline } from '../data/network';
import { createSync } from '../data/sync';
import { isNetworkError } from '../lib/api';
import { useAuth } from '../lib/auth';

const SyncContext = createContext(null);
const RETRY_MS = 30000;
const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function SyncProvider({ children }) {
  const { token } = useAuth();
  const online = useOnline();
  const [pending, setPending] = useState([]);
  const [syncing, setSyncing] = useState(false);
  const [sendingId, setSendingId] = useState(null); // the action uploading right now
  const [revision, setRevision] = useState(0); // bumps after a sync so screens refetch
  const syncRef = useRef(null);

  const refreshPending = useCallback(async () => {
    const store = await openLocalStore();
    setPending(await store.pending());
  }, []);

  const [lastError, setLastError] = useState(null); // why the last sync stopped
  const flush = useCallback(async () => {
    if (!token) return null;
    const store = await openLocalStore();
    syncRef.current ||= createSync({ storage: store, execute, isNetworkError, onStart: (a) => {
      setSendingId(a?.id || null);
      refreshPending(); // the list drops each garment as soon as it is up
    } });
    if (!(await store.pending()).length) return null;
    setSyncing(true);
    try {
      const report = await syncRef.current.flush();
      setLastError(report.error || null);
      if (report.rejected.length) {
        Alert.alert(
          'Algunos cambios no se aplicaron',
          report.rejected.map((r) => `• ${r.action.label}: ${r.message}`).join('\n') + '\n\nAlguien cambió estos datos desde otro lugar mientras estabas sin conexión.',
        );
      }
      if (report.sent || report.rejected.length) setRevision((r) => r + 1);
      // Something was queued after the flush read the list for the last time.
      if (!report.stoppedBy && report.left) setTimeout(() => flushRef.current?.(), 0);
      return report;
    } catch (err) {
      // A bug in an executor must not leave the outbox stuck in silence.
      const report = { error: { message: err?.message || String(err) } };
      setLastError(report.error);
      return report;
    } finally {
      setSyncing(false);
      setSendingId(null);
      refreshPending();
    }
  }, [token, refreshPending]);
  const flushRef = useRef(flush);
  flushRef.current = flush;

  // Lifecycle: sync on login, on reconnect and when the app returns to the foreground.
  useEffect(() => {
    if (!token) {
      setPending([]);
      syncRef.current = null;
      return undefined;
    }
    refreshPending().then(flush);
    const offNet = onConnectivityChange((isUp) => isUp && flush());
    const appSub = AppState.addEventListener('change', (s) => s === 'active' && flush());
    return () => {
      offNet();
      appSub.remove();
    };
  }, [token, flush, refreshPending]);

  const queue = useCallback(
    async (kind, payload, label) => {
      const store = await openLocalStore();
      await store.enqueue({ id: newId(), kind, payload, label });
      await refreshPending();
    },
    [refreshPending],
  );

  const perform = useCallback(
    async (kind, payload, label, { offlineAllowed = true } = {}) => {
      try {
        const result = await execute({ kind, payload });
        return { queued: false, result };
      } catch (err) {
        if (!offlineAllowed || !isNetworkError(err)) throw err;
        await queue(kind, payload, label);
        return { queued: true };
      }
    },
    [queue],
  );

  const waiting = pending.length > 0;
  useEffect(() => {
    if (!token || !waiting || !online) return undefined;
    const timer = setInterval(flush, RETRY_MS);
    return () => clearInterval(timer); // constitution 4: no timer outlives its owner
  }, [token, waiting, online, flush]);

  const value = useMemo(
    () => ({ online, pending, syncing, sendingId, revision, lastError, perform, queue, flush }),
    [online, pending, syncing, sendingId, revision, lastError, perform, queue, flush],
  );
  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

export function useSync() {
  return useContext(SyncContext);
}
