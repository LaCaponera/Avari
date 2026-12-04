import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { destroyLocalStore } from '../data/localStore';
import { api, setAuthToken, setUnauthorizedHandler } from './api';

const TOKEN_KEY = 'avari.token';
const AuthContext = createContext(null);
// Readable only while the phone is unlocked, and never copied to backups or another device.
const KEYCHAIN = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

// The owner's session token lives in the Keychain (iOS) / Keystore (Android)
// through expo-secure-store, never in AsyncStorage or plain files.
export function AuthProvider({ children }) {
  const [state, setState] = useState({ ready: false, token: null });

  const logout = useCallback(async () => {
    setAuthToken(null);
    setState({ ready: true, token: null });
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    await destroyLocalStore(); // cached orders hold customer phone numbers
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    SecureStore.getItemAsync(TOKEN_KEY)
      .then((token) => {
        setAuthToken(token);
        setState({ ready: true, token });
      })
      .catch(() => setState({ ready: true, token: null }));
  }, [logout]);

  const login = useCallback(async (email, password) => {
    const { token } = await api.login(email, password);
    await SecureStore.setItemAsync(TOKEN_KEY, token, KEYCHAIN);
    setAuthToken(token);
    setState({ ready: true, token });
  }, []);

  const value = useMemo(() => ({ ...state, login, logout }), [state, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
