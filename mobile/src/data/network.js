// One source of truth for "is the phone online?" (NetInfo).
import NetInfo from '@react-native-community/netinfo';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { API_URL } from '../lib/config';

// In the browser NetInfo checks reachability by fetching "/" by default.
// Ask Avari's own health endpoint instead (same origin, allowed by the CSP,
// and it means "the server answers", which is what the app needs).
if (Platform.OS === 'web') {
  NetInfo.configure({
    reachabilityUrl: `${API_URL}/api/health`,
    reachabilityTest: async (response) => response.status === 200,
    reachabilityShortTimeout: 5 * 1000,
    reachabilityLongTimeout: 60 * 1000,
    reachabilityRequestTimeout: 15 * 1000,
  });
}

let online = true;
const listeners = new Set();

const toOnline = (state) => state.isConnected !== false && state.isInternetReachable !== false;

NetInfo.addEventListener((state) => {
  const next = toOnline(state);
  if (next === online) return;
  online = next;
  listeners.forEach((fn) => fn(online));
});

// Browsers also say when the device itself drops off the network (airplane
// mode, no Wi-Fi): react at once instead of waiting for the next check.
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  const set = (next) => {
    if (next === online) return;
    online = next;
    listeners.forEach((fn) => fn(online));
  };
  window.addEventListener('offline', () => set(false));
  window.addEventListener('online', () => NetInfo.refresh().then((state) => set(toOnline(state))).catch(() => set(true)));
  if (navigator.onLine === false) online = false;
}

export const isOnline = () => online;

export function onConnectivityChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useOnline() {
  return useSyncExternalStore(onConnectivityChange, isOnline, isOnline);
}
