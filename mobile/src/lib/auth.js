import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { api, setAuthToken, setUnauthorizedHandler } from './api';

const TOKEN_KEY = 'avari.token';
const AuthContext = createContext(null);

// Keeps Daniel's session token in the iPhone keychain (expo-secure-store).
export function AuthProvider({ children }) {
  const [state, setState] = useState({ ready: false, token: null });

  const logout = useCallback(async () => {
    setAuthToken(null);
    setState({ ready: true, token: null });
    await SecureStore.deleteItemAsync(TOKEN_KEY);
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

  const login = useCallback(async (password) => {
    const { token } = await api.login(password);
    await SecureStore.setItemAsync(TOKEN_KEY, token);
    setAuthToken(token);
    setState({ ready: true, token });
  }, []);

  const value = useMemo(() => ({ ...state, login, logout }), [state, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
