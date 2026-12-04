// One source of truth for "is the phone online?" (NetInfo).
import NetInfo from '@react-native-community/netinfo';
import { useSyncExternalStore } from 'react';

let online = true;
const listeners = new Set();

const toOnline = (state) => state.isConnected !== false && state.isInternetReachable !== false;

NetInfo.addEventListener((state) => {
  const next = toOnline(state);
  if (next === online) return;
  online = next;
  listeners.forEach((fn) => fn(online));
});

export const isOnline = () => online;

export function onConnectivityChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useOnline() {
  return useSyncExternalStore(onConnectivityChange, isOnline, isOnline);
}
