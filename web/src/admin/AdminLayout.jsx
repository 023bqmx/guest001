import { useEffect, useRef, useState } from 'react';
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { adminApi } from '../api.js';
import { useAdmin } from './AdminContext.jsx';
import { thaiDateTime } from '../format.js';
import { Spinner } from '../components/ui.jsx';
import { IconChart, IconUsers, IconUserPlus, IconList, IconInbox, IconShield, IconBell, IconLogout, IconMenu, Smiley } from '../components/Icons.jsx';

const MENU = [
  { to: '/admin', label: 'ภาพรวม', Icon: IconChart, end: true },
  { to: '/admin/accounts', label: 'จัดการบัญชี', Icon: IconUsers },
  { to: '/admin/create', label: 'สร้างบัญชีใหม่', Icon: IconUserPlus },
  { to: '/admin/transactions', label: 'ธุรกรรมทั้งหมด', Icon: IconList },
  { to: '/admin/requests', label: 'คำขอเปิดบัญชี', Icon: IconInbox },
  { to: '/admin/audit', label: 'Audit Logs', Icon: IconShield },
];

function Bell() {
  const { notes, loadNotes } = useAdmin();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const ref = useRef(null);
  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  const openNote = async (n) => {
    if (!n.is_read) { await adminApi.post(`/notifications/${n.id}/read`); loadNotes(); }
    setOpen(false);
    if (n.ref_type === 'account_request') nav(`/admin/requests?focus=${n.ref_id}`);
  };
  const readAll = async () => { await adminApi.post('/notifications/read-all'); loadNotes(); };
  return (
    <div className="bell" ref={ref}>
      <button type="button" className="round-btn" onClick={() => setOpen((o) => !o)} aria-label={`การแจ้งเตือน ${notes.unread} รายการที่ยังไม่อ่าน`}>
        <IconBell size={24} />{notes.unread > 0 && <span className="badge">{notes.unread > 99 ? '99+' : notes.unread}</span>}
      </button>
      {open && (
        <div className="bell-panel">
          <div className="bell-head"><strong>การแจ้งเตือน</strong>{notes.unread > 0 && <button type="button" className="link small" onClick={readAll}>อ่านทั้งหมด</button>}</div>
          {notes.items.length === 0 ? <p className="muted pad">ยังไม่มีการแจ้งเตือน</p> : (
            <ul>{notes.items.map((n) => (
              <li key={n.id}><button type="button" className={`note ${n.is_read ? '' : 'unread'}`} onClick={() => openNote(n)}>
                <span className="note-msg">{n.message}</span><span className="small muted">{thaiDateTime(n.created_at)}</span>
              </button></li>
            ))}</ul>
          )}
        </div>
      )}
    </div>
  );
}

export function AdminLayout() {
  const { admin, logout } = useAdmin();
  const [drawer, setDrawer] = useState(false);
  const loc = useLocation();
  const nav = useNavigate();
  useEffect(() => setDrawer(false), [loc.pathname]);
  if (admin === undefined) return <div className="center-screen"><Spinner /></div>;
  if (!admin) return <Navigate to="/login" replace />;
  return (
    <div className="admin-shell">
      <aside className={`admin-side ${drawer ? 'open' : ''}`}>
        <div className="admin-brand"><Smiley size={40} /><div><strong>Book Banking</strong><span className="small muted">Admin Console</span></div></div>
        <nav>{MENU.map(({ to, label, Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => `side-link${isActive ? ' active' : ''}`}><Icon size={22} />{label}</NavLink>
        ))}</nav>
      </aside>
      {drawer && <div className="drawer-backdrop" onClick={() => setDrawer(false)} />}
      <div className="admin-body">
        <header className="admin-top">
          <button type="button" className="round-btn only-mobile" onClick={() => setDrawer(true)} aria-label="เปิดเมนู"><IconMenu /></button>
          <div className="admin-who"><span className="muted small">ผู้ดูแล</span><strong>{admin.username}</strong></div>
          <Bell />
          <button type="button" className="round-btn" onClick={async () => { await logout(); nav('/login'); }} aria-label="ออกจากระบบผู้ดูแล"><IconLogout size={22} /></button>
        </header>
        <main className="admin-main"><Outlet /></main>
      </div>
    </div>
  );
}
