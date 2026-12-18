import * as SecureStore from './secureStore';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { destroyLocalStore } from '../data/localStore';
import { api, setAuthToken, setUnauthorizedHandler } from './api';

const TOKEN_KEY = 'avari.token';
const OWNER_KEY = 'avari.owner'; // who the local data belongs to (email)
// Last email used to log in, so the login screen comes filled in. Not a
// secret, and kept after logout (the password never is).
const LAST_EMAIL_KEY = 'avari.lastEmail';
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
  const [state, setState] = useState({ ready: false, token: null, expired: false, lastEmail: '' });

  const logout = useCallback(async () => {
    setAuthToken(null);
    setState((s) => ({ ready: true, token: null, expired: false, lastEmail: s.lastEmail }));
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    await SecureStore.deleteItemAsync(OWNER_KEY);
    await destroyLocalStore(); // cached orders hold customer phone numbers
  }, []);

  const expire = useCallback(async () => {
    setAuthToken(null);
    setState((s) => ({ ready: true, token: null, expired: true, lastEmail: s.lastEmail }));
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(expire);
    Promise.all([SecureStore.getItemAsync(TOKEN_KEY), SecureStore.getItemAsync(LAST_EMAIL_KEY).catch(() => null)])
      .then(([token, lastEmail]) => {
        setAuthToken(token);
        setState({ ready: true, token, lastEmail: lastEmail || '' });
        // Renew the session on every open (30 days each time): an owner who
        // keeps using the app never sees the login screen again. Offline or
        // a slow server: keep the current token and try next time.
        if (token) {
          api
            .refresh()
            .then(async ({ token: fresh }) => {
              if (!fresh) return;
              await SecureStore.setItemAsync(TOKEN_KEY, fresh, KEYCHAIN);
              setAuthToken(fresh);
              setState((s) => (s.token ? { ...s, token: fresh } : s));
            })
            .catch(() => {});
        }
      })
      .catch(() => setState({ ready: true, token: null, lastEmail: '' }));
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
    await SecureStore.setItemAsync(LAST_EMAIL_KEY, owner, KEYCHAIN).catch(() => {});
    setAuthToken(token);
    setState({ ready: true, token, expired: false, lastEmail: owner });
  }, []);

  // The server ends every other session and hands this phone a new token.
  const changePassword = useCallback(async (currentPassword, newPassword) => {
    const { token } = await api.changePassword(currentPassword, newPassword);
    await SecureStore.setItemAsync(TOKEN_KEY, token, KEYCHAIN);
    setAuthToken(token);
    setState((s) => ({ ...s, token }));
  }, []);

  const value = useMemo(() => ({ ...state, login, logout, changePassword }), [state, login, logout, changePassword]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
