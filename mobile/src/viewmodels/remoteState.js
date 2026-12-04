// The state machine every screen uses for data that comes from the server.
//
//   idle ──FETCH──▶ loading ──RESOLVE──▶ success
//                     │  ▲     └─REJECT─▶ error      (server said no: 4xx/5xx)
//                     │  └──────FETCH──── offline    (no connection)
//                     └─CACHE (saved copy shown while loading)
//
// Rules: data is never thrown away on a failure (an error or offline state
// still shows the last good data), and impossible transitions are ignored
// instead of crashing (e.g. a late RESOLVE after the screen went idle).
export const Status = Object.freeze({ IDLE: 'idle', LOADING: 'loading', SUCCESS: 'success', ERROR: 'error', OFFLINE: 'offline' });

export const initialState = Object.freeze({ status: Status.IDLE, data: null, error: null, savedAt: null, fromCache: false });

const TRANSITIONS = {
  idle: { FETCH: 'loading' },
  loading: { CACHE: 'loading', RESOLVE: 'success', REJECT: 'error', OFFLINE: 'offline' },
  success: { FETCH: 'loading', PATCH: 'success' },
  error: { FETCH: 'loading', PATCH: 'error' },
  offline: { FETCH: 'loading', PATCH: 'offline' },
};

export function canTransition(status, type) {
  return Boolean(TRANSITIONS[status]?.[type]);
}

export function remoteReducer(state, event) {
  const next = TRANSITIONS[state.status]?.[event.type];
  if (!next) return state;
  switch (event.type) {
    case 'FETCH':
      return { ...state, status: next, error: null };
    case 'CACHE':
      // Only fill in while nothing fresher is on screen.
      return state.data ? state : { ...state, status: next, data: event.data, savedAt: event.savedAt, fromCache: true };
    case 'RESOLVE':
      return { status: next, data: event.data, error: null, savedAt: Date.now(), fromCache: false };
    case 'REJECT':
      return { ...state, status: next, error: event.error };
    case 'OFFLINE':
      return { ...state, status: next, error: null };
    case 'PATCH':
      // Optimistic local change (an action queued while offline).
      return { ...state, data: event.update(state.data) };
    default:
      return state;
  }
}
