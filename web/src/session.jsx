import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, ApiError } from './api.js';

const Ctx = createContext(null);
export const useSession = () => useContext(Ctx);

export function SessionProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const { user } = await api.get('/me');
      setUser(user);
      return user;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const logout = useCallback(async () => {
    try { await api.post('/auth/logout'); } catch { /* ignore */ }
    api.resetCsrf();
    setUser(null);
  }, []);

  return <Ctx.Provider value={{ user, setUser, loading, refresh, logout }}>{children}</Ctx.Provider>;
}

/** Live balance updates (e.g. when someone transfers money to this account). */
export function useBalanceStream(onEvent) {
  const { user } = useSession();
  useEffect(() => {
    if (!user || user.mustChangePin) return;
    const es = new EventSource('/api/me/stream');
    es.addEventListener('balance', (e) => onEvent(JSON.parse(e.data)));
    return () => es.close();
  }, [user?.id, user?.mustChangePin, onEvent]);
}
