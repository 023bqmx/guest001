import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useSession } from '../session.jsx';
import { PinInput, ErrorText, Spinner, useToast } from '../components/ui.jsx';
import { IconLock } from '../components/Icons.jsx';

export function ChangePinPage() {
  const { user, loading, refresh, logout } = useSession();
  const nav = useNavigate();
  const toast = useToast();
  const [cur, setCur] = useState('');
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  const forced = user.mustChangePin;

  const submit = async (e) => {
    e.preventDefault();
    if (p1 !== p2) return setErr('PIN ใหม่ทั้งสองช่องไม่ตรงกัน');
    setErr(''); setBusy(true);
    try {
      await api.post('/auth/change-pin', { currentPin: cur, newPin: p1 });
      await refresh();
      toast('เปลี่ยน PIN เรียบร้อยแล้ว');
      nav('/', { replace: true });
    } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };

  return (
    <div className="narrow-page">
      <div className="card stack">
        <div className="center"><span className="txn-icon big ic-yellow"><IconLock size={34} /></span></div>
        <h2 className="center">{forced ? 'ตั้ง PIN ใหม่ก่อนใช้งาน' : 'เปลี่ยน PIN'}</h2>
        {forced && <p className="muted center">เพื่อความปลอดภัย กรุณาเปลี่ยน PIN เริ่มต้นที่ได้รับจากเจ้าหน้าที่</p>}
        <form className="stack" onSubmit={submit}>
          <PinInput id="cur" label="PIN ปัจจุบัน" value={cur} onChange={setCur} autoFocus />
          <PinInput id="p1" label="PIN ใหม่ (6 หลัก)" value={p1} onChange={setP1} />
          <PinInput id="p2" label="ยืนยัน PIN ใหม่" value={p2} onChange={setP2} />
          <p className="small muted">หลีกเลี่ยงเลขเรียง เช่น 123456 หรือเลขซ้ำ เช่น 111111</p>
          <ErrorText>{err}</ErrorText>
          <button className="btn btn-green btn-lg" disabled={busy || cur.length !== 6 || p1.length !== 6 || p2.length !== 6}>{busy ? <Spinner /> : 'บันทึก PIN ใหม่'}</button>
          {forced
            ? <button type="button" className="btn btn-ghost" onClick={async () => { await logout(); nav('/login'); }}>ออกจากระบบ</button>
            : <button type="button" className="btn btn-ghost" onClick={() => nav(-1)}>ยกเลิก</button>}
        </form>
      </div>
    </div>
  );
}
