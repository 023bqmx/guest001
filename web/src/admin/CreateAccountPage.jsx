import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { adminApi } from '../api.js';
import { baht, cleanAmount, withCommas, copyText } from '../format.js';
import { Spinner, ErrorText, useToast } from '../components/ui.jsx';
import { IconCheck, IconCopy } from '../components/Icons.jsx';

function randomPin() {
  const weak = (p) => /^(\d)\1{5}$/.test(p) || '01234567890'.includes(p) || '09876543210'.includes(p);
  let p;
  do { const a = new Uint32Array(1); crypto.getRandomValues(a); p = String(a[0] % 1e6).padStart(6, '0'); } while (weak(p));
  return p;
}

export function CreateAccountPage() {
  const [params] = useSearchParams();
  const requestId = params.get('request') ? Number(params.get('request')) : undefined;
  const toast = useToast();
  const [f, setF] = useState({ fullName: '', phone: '', email: '', pin: randomPin(), initialCash: '', initialBalance: '' });
  const [req, setReq] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(null);

  useEffect(() => {
    if (!requestId) return;
    adminApi.get(`/requests/${requestId}`).then(({ item }) => {
      setReq(item);
      setF((x) => ({ ...x, fullName: item.fullName, phone: item.phone || '', email: item.email || '' }));
    }).catch((e) => setErr(e.message));
  }, [requestId]);

  const set = (k) => (e) => setF({ ...f, [k]: k === 'pin' ? e.target.value.replace(/\D/g, '').slice(0, 6) : ['initialCash', 'initialBalance'].includes(k) ? cleanAmount(e.target.value) : e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      const r = await adminApi.post('/accounts', { ...f, requestId });
      setCreated(r);
    } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };

  if (created) {
    const info = `Book Banking\nชื่อบัญชี: ${created.account.fullName}\nเลขบัญชี: ${created.account.accountNumber}\nPIN เริ่มต้น: ${created.initialPin}\n(ระบบจะให้เปลี่ยน PIN เมื่อเข้าสู่ระบบครั้งแรก)`;
    return (
      <div className="narrow-admin">
        <div className="card success-card">
          <div className="success-badge"><IconCheck size={40} /></div>
          <h2>สร้างบัญชีสำเร็จ</h2>
          <div className="big-acc mono">{created.account.accountNumber}</div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={async () => (await copyText(created.account.accountNumber)) && toast('คัดลอกเลขบัญชีแล้ว')}><IconCopy size={16} /> คัดลอกเลขบัญชี</button>
          <dl className="kv">
            <div><dt>ชื่อเจ้าของบัญชี</dt><dd>{created.account.fullName}</dd></div>
            <div><dt>PIN เริ่มต้น</dt><dd className="mono strong">{created.initialPin}</dd></div>
            <div><dt>เงินในบัญชี</dt><dd>{baht(created.account.accountBalance)}</dd></div>
            <div><dt>เงินสดในมือ</dt><dd>{baht(created.account.cashBalance)}</dd></div>
          </dl>
          <p className="small muted">ผู้ใช้จะถูกบังคับให้เปลี่ยน PIN เมื่อเข้าสู่ระบบครั้งแรก ข้อมูล PIN จะแสดงเพียงครั้งนี้เท่านั้น</p>
          <button type="button" className="btn btn-blue" onClick={async () => (await copyText(info)) && toast('คัดลอกข้อมูลเข้าสู่ระบบแล้ว')}><IconCopy size={18} /> คัดลอกข้อมูลสำหรับเข้าสู่ระบบ</button>
          <div className="row-2">
            <Link className="btn btn-ghost" to={`/admin/accounts/${created.account.id}`}>ดูบัญชี</Link>
            <button type="button" className="btn btn-green" onClick={() => { setCreated(null); setReq(null); setF({ fullName: '', phone: '', email: '', pin: randomPin(), initialCash: '', initialBalance: '' }); }}>สร้างบัญชีถัดไป</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="narrow-admin stack-lg">
      <h1 className="admin-title">สร้างบัญชีใหม่</h1>
      {req && <div className="card note-card">สร้างจากคำขอ #{req.id} ของ <strong>{req.fullName}</strong> ({req.phone}){req.details && <div className="small muted">“{req.details}”</div>}</div>}
      <form className="card stack" onSubmit={submit}>
        <div className="field"><label htmlFor="c-name">ชื่อเจ้าของบัญชี *</label><input id="c-name" className="input" maxLength={100} value={f.fullName} onChange={set('fullName')} /></div>
        <div className="row-2">
          <div className="field"><label htmlFor="c-phone">เบอร์ติดต่อ</label><input id="c-phone" className="input" value={f.phone} onChange={set('phone')} /></div>
          <div className="field"><label htmlFor="c-email">อีเมล</label><input id="c-email" className="input" value={f.email} onChange={set('email')} /></div>
        </div>
        <div className="field"><label htmlFor="c-pin">PIN เริ่มต้น (6 หลัก) *</label>
          <div className="input-wrap"><input id="c-pin" className="input mono" inputMode="numeric" value={f.pin} onChange={set('pin')} />
            <button type="button" className="input-icon-btn text" onClick={() => setF({ ...f, pin: randomPin() })}>สุ่มใหม่</button></div></div>
        <div className="row-2">
          <div className="field"><label htmlFor="c-cash">เงินสดเริ่มต้น</label><div className="amount-input sm"><span>฿</span><input id="c-cash" inputMode="decimal" placeholder="0" value={withCommas(f.initialCash)} onChange={set('initialCash')} /></div></div>
          <div className="field"><label htmlFor="c-bal">ยอดเงินเริ่มต้นในบัญชี</label><div className="amount-input sm"><span>฿</span><input id="c-bal" inputMode="decimal" placeholder="0" value={withCommas(f.initialBalance)} onChange={set('initialBalance')} /></div></div>
        </div>
        <p className="small muted">เลขบัญชีจะถูกสร้างอัตโนมัติและไม่ซ้ำกับบัญชีอื่น</p>
        <ErrorText>{err}</ErrorText>
        <button className="btn btn-green btn-lg" disabled={busy || f.fullName.trim().length < 2 || f.pin.length !== 6}>{busy ? <Spinner /> : 'สร้างบัญชี'}</button>
      </form>
    </div>
  );
}
