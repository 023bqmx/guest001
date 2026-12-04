import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { adminApi } from '../api.js';

const Ctx = createContext(null);
export const useAdmin = () => useContext(Ctx);

export function AdminProvider({ children }) {
  const [admin, setAdmin] = useState(undefined);
  const [notes, setNotes] = useState({ items: [], unread: 0 });
  const [tick, setTick] = useState(0); // bump to make pages reload after live events

  const loadNotes = useCallback(async () => {
    try { setNotes(await adminApi.get('/notifications')); } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    adminApi.get('/me').then((r) => setAdmin(r.admin)).catch(() => setAdmin(null));
  }, []);

  useEffect(() => {
    if (!admin) return;
    loadNotes();
    const es = new EventSource('/api/admin/notifications/stream');
    es.addEventListener('notification', () => { loadNotes(); setTick((t) => t + 1); });
    return () => es.close();
  }, [admin, loadNotes]);

  const logout = async () => {
    try { await adminApi.post('/auth/logout'); } catch { /* ignore */ }
    adminApi.resetCsrf();
    setAdmin(null);
  };
  return <Ctx.Provider value={{ admin, setAdmin, notes, loadNotes, tick, logout }}>{children}</Ctx.Provider>;
}
