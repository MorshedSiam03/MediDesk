import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api, { tokenStore, USER_KEY } from '../lib/api';

const AuthContext = createContext(null);

// Last known user so the app opens instantly; checked with the server in the background
const readUser = () => {
  try {
    return tokenStore.get() ? JSON.parse(localStorage.getItem(USER_KEY) || 'null') : null;
  } catch {
    return null;
  }
};
const writeUser = (u) => {
  try {
    if (u) localStorage.setItem(USER_KEY, JSON.stringify(u));
    else localStorage.removeItem(USER_KEY);
  } catch {
    /* ignore */
  }
};

export function AuthProvider({ children }) {
  const [user, setUserState] = useState(readUser);
  const [loading, setLoading] = useState(() => Boolean(tokenStore.get()) && !readUser());

  const setUser = useCallback((u) => {
    setUserState((prev) => {
      const next = typeof u === 'function' ? u(prev) : u;
      writeUser(next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (!tokenStore.get()) return;
    api
      .get('/auth/me')
      .then((r) => setUser(r.data.user))
      .catch((e) => {
        // Logged out only when the server says so — never because the internet is slow
        if (e.response?.status === 401) {
          tokenStore.clear();
          setUser(null);
        }
      })
      .finally(() => setLoading(false));
  }, [setUser]);

  const login = useCallback(
    async (email, password) => {
      const { data } = await api.post('/auth/login', { email, password });
      tokenStore.set(data.token);
      setUser(data.user);
      return data.user;
    },
    [setUser]
  );

  const logout = useCallback(() => {
    tokenStore.clear();
    setUser(null);
  }, [setUser]);

  return <AuthContext.Provider value={{ user, setUser, loading, login, logout }}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);
