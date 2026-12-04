import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { PageHeader, ErrorText, Spinner } from '../components/ui.jsx';
import { IconCheck } from '../components/Icons.jsx';

export function RequestAccountPage() {
  const [f, setF] = useState({ fullName: '', phone: '', email: '', details: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: k === 'phone' ? e.target.value.replace(/\D/g, '').slice(0, 10) : e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setErr(''); setBusy(true);
    try { await api.post('/account-requests', f); setDone(true); } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };

  if (done) return (
    <div className="narrow-page">
      <div className="card success-card">
        <div className="success-badge"><IconCheck size={40} /></div>
        <h2>ระบบได้รับคำขอแล้ว</h2>
        <p className="muted">เจ้าหน้าที่จะตรวจสอบและสร้างบัญชีให้ หลังอนุมัติคุณจะได้รับเลขบัญชีและ PIN เริ่มต้นเพื่อเข้าสู่ระบบ</p>
        <Link to="/login" className="btn btn-blue btn-lg">กลับหน้าเข้าสู่ระบบ</Link>
      </div>
    </div>
  );

  return (
    <div className="narrow-page">
      <PageHeader title="ขอเปิดบัญชีใหม่" back="/login" />
      <form className="card stack" onSubmit={submit}>
        <div className="field"><label htmlFor="rq-name">ชื่อ-นามสกุล *</label>
          <input id="rq-name" className="input" maxLength={100} value={f.fullName} onChange={set('fullName')} autoComplete="name" /></div>
        <div className="field"><label htmlFor="rq-phone">เบอร์ติดต่อ *</label>
          <input id="rq-phone" className="input" inputMode="tel" placeholder="0812345678" value={f.phone} onChange={set('phone')} autoComplete="tel" /></div>
        <div className="field"><label htmlFor="rq-email">อีเมล <span className="muted">(ถ้ามี)</span></label>
          <input id="rq-email" className="input" type="email" maxLength={120} value={f.email} onChange={set('email')} autoComplete="email" /></div>
        <div className="field"><label htmlFor="rq-details">รายละเอียดเพิ่มเติม <span className="muted">(ไม่บังคับ)</span></label>
          <textarea id="rq-details" className="input textarea" maxLength={500} rows={3} value={f.details} onChange={set('details')} /></div>
        <ErrorText>{err}</ErrorText>
        <button className="btn btn-green btn-lg" disabled={busy || f.fullName.trim().length < 2 || f.phone.length < 9}>{busy ? <Spinner /> : 'ส่งคำขอ'}</button>
        <p className="small muted center">บัญชีจะใช้งานได้หลังเจ้าหน้าที่อนุมัติและสร้างบัญชีให้เท่านั้น</p>
      </form>
    </div>
  );
}
