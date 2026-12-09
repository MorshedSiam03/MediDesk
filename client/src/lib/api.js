import axios from 'axios';

export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5002').replace(/\/$/, '');
const TOKEN_KEY = 'medidesk_token';
export const USER_KEY = 'medidesk_user';

const safe = (fn) => {
  try {
    return fn();
  } catch {
    return null;
  }
};
export const tokenStore = {
  get: () => safe(() => localStorage.getItem(TOKEN_KEY)),
  set: (t) => safe(() => localStorage.setItem(TOKEN_KEY, t)),
  clear: () => safe(() => localStorage.removeItem(TOKEN_KEY)),
};

// 30s: generous for slow mobile data
const api = axios.create({ baseURL: `${API_URL}/api`, timeout: 30000 });

api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

const RETRYABLE = (err) => !err.response || err.code === 'ECONNABORTED' || [502, 503, 504].includes(err.response.status);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const cfg = err.config || {};
    // Weak signal: try a read again (twice). Saves are never repeated automatically.
    if (cfg.method === 'get' && RETRYABLE(err) && (cfg._retry || 0) < 2 && cfg.responseType !== 'blob') {
      cfg._retry = (cfg._retry || 0) + 1;
      await sleep(700 * 2 ** (cfg._retry - 1));
      return api(cfg);
    }
    const isLogin = cfg.url?.includes('/auth/login');
    if (err.response?.status === 401 && !isLogin) {
      tokenStore.clear();
      safe(() => localStorage.removeItem(USER_KEY));
      if (window.location.pathname !== '/login') window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export const errMsg = (err) => {
  if (err?.response?.data?.message) return err.response.data.message;
  if (err?.code === 'ECONNABORTED') return 'The connection is too slow — please try again';
  if (err && !err.response && (err.code === 'ERR_NETWORK' || err.message === 'Network Error')) {
    return navigator.onLine === false ? 'No internet connection' : 'Could not reach the server — check your internet';
  }
  return err?.message || 'Something went wrong';
};

/** A file that needs login (PDF), as a Blob */
export async function getPrivateFile(path) {
  const { data } = await api.get(path, { responseType: 'blob', timeout: 120000 });
  return data;
}

export default api;
