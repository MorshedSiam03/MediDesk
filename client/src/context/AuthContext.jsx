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

  /** Ask the server again (e.g. an admin gave credits since the page opened) */
  const refreshUser = useCallback(async () => {
    const { data } = await api.get('/auth/me');
    setUser(data.user);
    return data.user;
  }, [setUser]);

  /** The server sends the new balance after a credit is spent */
  const setCredits = useCallback(
    (credits) => {
      if (typeof credits === 'number') setUser((u) => (u ? { ...u, credits } : u));
    },
    [setUser]
  );

  const logout = useCallback(() => {
    // Recorded in the Activity Log; the token is thrown away here whatever the answer
    const token = tokenStore.get(); // sent with the request itself: it is cleared on the next line
    if (token) api.post('/auth/logout', null, { headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
    tokenStore.clear();
    setUser(null);
  }, [setUser]);

  return <AuthContext.Provider value={{ user, setUser, loading, login, logout, refreshUser, setCredits }}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);
