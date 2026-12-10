import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { api, adminApi } from '../api.js';
import { useSession } from '../session.jsx';
import { maskAccount, digitsOnly } from '../format.js';
import { Smiley, Cloud, IconGear, IconLock, IconHeart } from '../components/Icons.jsx';
import { PinInput, ErrorText, Modal, Spinner } from '../components/ui.jsx';

function AdminLoginModal({ open, onClose }) {
  const nav = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      await adminApi.post('/auth/login', { username, password });
      nav('/admin');
    } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };
  const close = () => { setPassword(''); setErr(''); onClose(); };
  return (
    <Modal open={open} onClose={close} title="เข้าสู่ระบบผู้ดูแล">
      <form onSubmit={submit} className="stack">
        <div className="field">
          <label htmlFor="admin-user">ชื่อผู้ใช้ผู้ดูแล</label>
          <input id="admin-user" className="input" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="admin-pass">รหัสผ่าน Admin</label>
          <input id="admin-pass" className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <ErrorText>{err}</ErrorText>
        <div className="row-2">
          <button type="button" className="btn btn-ghost" onClick={close}>ยกเลิก</button>
          <button className="btn btn-blue" disabled={busy || !username || !password}>{busy ? <Spinner /> : 'เข้าสู่ระบบ'}</button>
        </div>
      </form>
    </Modal>
  );
}

function SupportModal({ open, onClose }) {
  return (
    <Modal open={open} onClose={onClose} title="สนับสนุนผู้พัฒนา" className="support-modal">
      <div className="stack support-body">
        <p className="center muted support-lead">ขอบคุณที่ใช้ Book Banking นะ ถ้าชอบแอปนี้ เลี้ยงขนมผู้พัฒนาได้ด้วยการสแกน QR ด้านล่างเลย</p>
        <div className="support-qr"><img src="/support-qr.png" alt="QR Code สำหรับสนับสนุนผู้พัฒนา" width="600" height="592" /></div>
        <p className="center strong support-thanks">ทุกการสนับสนุนคือกำลังใจ ขอบคุณมาก ๆ เลย 💛</p>
        <button type="button" className="btn btn-ghost" onClick={onClose}>ปิด</button>
      </div>
    </Modal>
  );
}

export function LoginPage() {
  const { user, setUser } = useSession();
  const nav = useNavigate();
  const [acc, setAcc] = useState('');
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);

  if (user) return <Navigate to={user.mustChangePin ? '/change-pin' : '/'} replace />;
  const valid = digitsOnly(acc).length === 10 && pin.length === 6;

  const submit = async (e) => {
    e.preventDefault();
    if (!valid) return;
    setErr(''); setBusy(true);
    try {
      const { user } = await api.post('/auth/login', { accountNumber: acc, pin });
      setUser(user);
      nav(user.mustChangePin ? '/change-pin' : '/', { replace: true });
    } catch (ex) { setErr(ex.message); setPin(''); } finally { setBusy(false); }
  };

  return (
    <div className="login-page">
      <div className="sky-hero login-hero">
        <Cloud className="cloud cloud-a" /><Cloud className="cloud cloud-b" />
        <div className="brand">
          <div className="brand-logo"><Smiley size={84} /></div>
          <h1>Book Banking</h1>
        </div>
      </div>
      <form className="card login-card stack" onSubmit={submit}>
        <h2 className="card-title">เข้าสู่ระบบ</h2>
        <div className="field">
          <label htmlFor="acc">เลขบัญชี</label>
          <input id="acc" className="input mono-ish" inputMode="numeric" autoComplete="username" placeholder="000-0-00000-0"
            value={acc} onChange={(e) => setAcc(maskAccount(e.target.value))} autoFocus />
        </div>
        <PinInput value={pin} onChange={setPin} label="PIN 6 หลัก" />
        <ErrorText>{err}</ErrorText>
        <button className="btn btn-green btn-lg" disabled={!valid || busy}>{busy ? <Spinner /> : <><IconLock size={22} /> เข้าสู่ระบบ</>}</button>
        <p className="center muted">ยังไม่มีบัญชี? <Link to="/request-account" className="link">ขอเปิดบัญชีใหม่</Link></p>
      </form>
      <button type="button" className="fab-gear" onClick={() => setAdminOpen(true)} aria-label="ตั้งค่า / ผู้ดูแลระบบ"><IconGear size={26} /></button>
      <button type="button" className="fab-support" onClick={() => setSupportOpen(true)} aria-label="สนับสนุนผู้พัฒนา" title="สนับสนุนผู้พัฒนา"><IconHeart size={26} /></button>
      <SupportModal open={supportOpen} onClose={() => setSupportOpen(false)} />
      <AdminLoginModal open={adminOpen} onClose={() => setAdminOpen(false)} />
    </div>
  );
}
