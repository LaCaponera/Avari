import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { destroyLocalStore } from '../data/localStore';
import { api, setAuthToken, setUnauthorizedHandler } from './api';

const TOKEN_KEY = 'avari.token';
const OWNER_KEY = 'avari.owner'; // who the local data belongs to (email)
const AuthContext = createContext(null);
// Readable only while the phone is unlocked, and never copied to backups or another device.
const KEYCHAIN = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

// The owner's session token lives in the Keychain (iOS) / Keystore (Android)
// through expo-secure-store, never in AsyncStorage or plain files.
//
// Two ways to lose the session, treated differently:
//   logout()  the owner chose to leave: token, cache, outbox and key are
//             destroyed (crypto-shredding).
//   expire()  the server said 401 (token expired or no longer valid): only
//             the token goes. The encrypted outbox stays, because it may hold
//             work not sent yet (a garment with its photos). If the next login
//             is the same account it is sent; another account wipes it first.
export function AuthProvider({ children }) {
  const [state, setState] = useState({ ready: false, token: null, expired: false });

  const logout = useCallback(async () => {
    setAuthToken(null);
    setState({ ready: true, token: null, expired: false });
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    await SecureStore.deleteItemAsync(OWNER_KEY);
    await destroyLocalStore(); // cached orders hold customer phone numbers
  }, []);

  const expire = useCallback(async () => {
    setAuthToken(null);
    setState({ ready: true, token: null, expired: true });
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(expire);
    SecureStore.getItemAsync(TOKEN_KEY)
      .then((token) => {
        setAuthToken(token);
        setState({ ready: true, token });
      })
      .catch(() => setState({ ready: true, token: null }));
  }, [expire]);

  const login = useCallback(async (email, password) => {
    const { token } = await api.login(email, password);
    const owner = email.trim().toLowerCase();
    const previous = await SecureStore.getItemAsync(OWNER_KEY).catch(() => null);
    // Data left by a different account is never shown to, or sent as, this one.
    // (No record yet = a session from before this rule: keep its outbox.)
    if (previous && previous !== owner) await destroyLocalStore();
    await SecureStore.setItemAsync(OWNER_KEY, owner, KEYCHAIN);
    await SecureStore.setItemAsync(TOKEN_KEY, token, KEYCHAIN);
    setAuthToken(token);
    setState({ ready: true, token, expired: false });
  }, []);

  const value = useMemo(() => ({ ...state, login, logout }), [state, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
