// Generic "load from the server, fall back to the encrypted cache" hook.
// Every list/detail ViewModel is built on it. It owns:
//   - the state machine (remoteState.js)
//   - showing the saved copy instantly while the network request runs
//   - saving every good answer for next time / offline use
//   - cancelling the request when the screen goes away (no setState on an
//     unmounted screen, no wasted data)
//   - refetching when the app returns to the foreground, the phone
//     reconnects, or the outbox finished syncing
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useReducer, useRef } from 'react';
import { AppState } from 'react-native';
import { openLocalStore } from '../data/localStore';
import { isNetworkError } from '../lib/api';
import { initialState, remoteReducer } from './remoteState';
import { useSync } from './SyncProvider';

export function useResource(cacheKey, fetcher, { pollMs } = {}) {
  const [state, dispatch] = useReducer(remoteReducer, initialState);
  const { online, revision } = useSync();
  const controller = useRef(null);

  const load = useCallback(async () => {
    if (!cacheKey) return;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    dispatch({ type: 'FETCH' });
    const store = await openLocalStore();
    const saved = await store.read(cacheKey);
    if (abort.signal.aborted) return;
    if (saved) dispatch({ type: 'CACHE', data: saved.data, savedAt: saved.savedAt });
    try {
      const data = await fetcher(abort.signal);
      if (abort.signal.aborted) return;
      dispatch({ type: 'RESOLVE', data });
      store.write(cacheKey, data);
    } catch (err) {
      if (abort.signal.aborted) return;
      dispatch(isNetworkError(err) ? { type: 'OFFLINE' } : { type: 'REJECT', error: err.message });
    }
  }, [cacheKey, fetcher]);

  // Load when the screen gains focus; cancel and stop polling when it loses it.
  useFocusEffect(
    useCallback(() => {
      load();
      const timer = pollMs ? setInterval(() => AppState.currentState === 'active' && load(), pollMs) : null;
      const sub = AppState.addEventListener('change', (s) => s === 'active' && load());
      return () => {
        clearInterval(timer);
        sub.remove();
        controller.current?.abort();
      };
    }, [load, pollMs]),
  );

  // Back online or outbox synced → fresh data.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (online) load();
  }, [online, revision, load]);

  // Optimistic update for actions queued offline; saved too, so it survives a restart.
  const patch = useCallback(
    async (update) => {
      dispatch({ type: 'PATCH', update });
      const store = await openLocalStore();
      const saved = await store.read(cacheKey);
      if (saved) store.write(cacheKey, update(saved.data));
    },
    [cacheKey],
  );

  return { ...state, reload: load, patch };
}
