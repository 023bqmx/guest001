import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { adminApi, newIdemKey } from '../api.js';
import { baht, thaiDateTime, cleanAmount, amountNum, withCommas, copyText } from '../format.js';
import { Spinner, ErrorText, Modal, useToast } from '../components/ui.jsx';
import { StatusTag, TxnTable } from './common.jsx';
import { IconBack, IconCopy } from '../components/Icons.jsx';

function DeleteAccountButton({ account }) {
  const toast = useToast();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const matches = typed.replace(/\D/g, '') === account.accountNumber.replace(/\D/g, '');
  const close = () => { if (!busy) { setOpen(false); setTyped(''); setErr(''); } };
  const submit = async () => {
    setBusy(true); setErr('');
    try {
      await adminApi.post(`/accounts/${account.id}/delete`, { confirmAccountNumber: typed });
      toast(`ลบบัญชี ${account.accountNumber} แล้ว`);
      nav('/admin/accounts', { replace: true });
    } catch (e) { setErr(e.message); setBusy(false); }
  };
  return (
    <>
      <button type="button" className="btn btn-red btn-block" onClick={() => setOpen(true)}>ลบบัญชี</button>
      <Modal open={open} onClose={close} title="ลบบัญชีถาวร">
        <div className="stack">
          <p>บัญชี <strong>{account.fullName}</strong> ({account.accountNumber}) และประวัติทั้งหมดของบัญชีนี้จะถูกลบถาวร กู้คืนไม่ได้</p>
          <p className="small muted">รายการโอนกับบัญชีอื่นจะยังอยู่ในประวัติของบัญชีปลายทาง เพื่อให้ยอดเงินของเขาถูกต้อง</p>
          <div className="field"><label htmlFor="del-confirm">พิมพ์เลขบัญชี {account.accountNumber} เพื่อยืนยัน</label>
            <input id="del-confirm" className="input mono" inputMode="numeric" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} /></div>
          <ErrorText>{err}</ErrorText>
          <div className="row-2"><button type="button" className="btn btn-ghost" onClick={close}>ยกเลิก</button>
            <button type="button" className="btn btn-red" disabled={busy || !matches} onClick={submit}>{busy ? <Spinner /> : 'ลบถาวร'}</button></div>
        </div>
      </Modal>
    </>
  );
}

function AdjustForm({ account, onDone }) {
  const toast = useToast();
  const [wallet, setWallet] = useState('account');
  const [direction, setDirection] = useState('credit');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [idem, setIdem] = useState(newIdemKey);
  const before = wallet === 'account' ? account.accountBalance : account.cashBalance;
  const n = amountNum(amount);
  const after = Math.round((before + (direction === 'credit' ? n : -n)) * 100) / 100;
  const valid = n > 0 && after >= 0 && reason.trim().length >= 3;

  const submit = async () => {
    setBusy(true); setErr('');
    try {
      const r = await adminApi.post(`/accounts/${account.id}/adjust`, { wallet, direction, amount, reason: reason.trim(), idempotencyKey: idem });
      toast(`ปรับยอดสำเร็จ ${baht(r.before)} → ${baht(r.after)}`);
      setAmount(''); setReason(''); setConfirm(false); setIdem(newIdemKey());
      onDone();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <section className="card stack">
      <h2>ปรับยอดเงิน (Balance Adjustment)</h2>
      <p className="small muted">ไม่แก้ไขประวัติเดิม ระบบจะสร้างรายการปรับยอดใหม่และบันทึกชื่อผู้ดูแลที่ทำรายการ</p>
      <div className="seg">
        <button type="button" className={wallet === 'account' ? 'on' : ''} onClick={() => setWallet('account')}>เงินในบัญชี</button>
        <button type="button" className={wallet === 'cash' ? 'on' : ''} onClick={() => setWallet('cash')}>เงินสดในมือ</button>
      </div>
      <div className="seg">
        <button type="button" className={direction === 'credit' ? 'on green' : ''} onClick={() => setDirection('credit')}>+ เพิ่มยอด</button>
        <button type="button" className={direction === 'debit' ? 'on red' : ''} onClick={() => setDirection('debit')}>− หักยอด</button>
      </div>
      <div className="field"><label htmlFor="adj-amt">จำนวนเงิน</label>
        <div className={`amount-input sm ${after < 0 ? 'invalid' : ''}`}><span>฿</span><input id="adj-amt" inputMode="decimal" placeholder="0" value={withCommas(amount)} onChange={(e) => setAmount(cleanAmount(e.target.value))} /></div></div>
      <div className="field"><label htmlFor="adj-reason">เหตุผล (บังคับ)</label>
        <textarea id="adj-reason" className="input textarea" rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="เช่น ชดเชยรายการผิดพลาด" /></div>
      <div className="card summary flat">
        <div className="sum-row"><span>ยอดก่อนปรับ</span><strong>{baht(before)}</strong></div>
        <div className="sum-row big"><span>ยอดหลังปรับ</span><strong className={after < 0 ? 'neg' : ''}>{baht(after)}</strong></div>
      </div>
      {after < 0 && <p className="error-text">หักเกินยอดคงเหลือไม่ได้</p>}
      <button type="button" className="btn btn-blue" disabled={!valid} onClick={() => { setErr(''); setConfirm(true); }}>ตรวจสอบและปรับยอด</button>
      <Modal open={confirm} onClose={() => !busy && setConfirm(false)} title="ยืนยันการปรับยอด">
        <div className="stack">
          <p>{direction === 'credit' ? 'เพิ่ม' : 'หัก'}{wallet === 'account' ? 'เงินในบัญชี' : 'เงินสดในมือ'} ของ <strong>{account.fullName}</strong></p>
          <div className="confirm-amount">{baht(direction === 'credit' ? n : -n, { sign: true })}</div>
          <div className="sum-row"><span>ยอดก่อน → หลัง</span><strong>{baht(before)} → {baht(after)}</strong></div>
          <div className="sum-row"><span>เหตุผล</span><strong>{reason}</strong></div>
          <ErrorText>{err}</ErrorText>
          <div className="row-2"><button type="button" className="btn btn-ghost" onClick={() => setConfirm(false)} disabled={busy}>ยกเลิก</button>
            <button type="button" className="btn btn-blue" onClick={submit} disabled={busy}>{busy ? <Spinner /> : 'ยืนยัน'}</button></div>
        </div>
      </Modal>
    </section>
  );
}

export function AccountDetailPage() {
  const { id } = useParams();
  const toast = useToast();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [statusModal, setStatusModal] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [tempPin, setTempPin] = useState(null);

  const load = useCallback(() => adminApi.get(`/accounts/${id}`).then(setD).catch((e) => setErr(e.message)), [id]);
  useEffect(() => { load(); }, [load]);
  if (err && !d) return <ErrorText>{err}</ErrorText>;
  if (!d) return <div className="center pad"><Spinner /></div>;
  const a = d.account;
  const target = a.status === 'active' ? 'suspended' : 'active';

  const changeStatus = async () => {
    setBusy(true); setErr('');
    try { await adminApi.post(`/accounts/${a.id}/status`, { status: target, reason }); setStatusModal(false); setReason(''); toast(target === 'suspended' ? 'ระงับบัญชีแล้ว' : 'เปิดใช้งานบัญชีแล้ว'); load(); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const resetPin = async () => {
    setBusy(true);
    try { const r = await adminApi.post(`/accounts/${a.id}/reset-pin`); setTempPin(r.temporaryPin); load(); } catch (e) { toast(e.message, 'err'); } finally { setBusy(false); }
  };

  return (
    <div className="stack-lg">
      <Link to="/admin/accounts" className="link back-link"><IconBack size={18} /> กลับไปรายการบัญชี</Link>
      <div className="title-row"><h1 className="admin-title">{a.fullName}</h1><StatusTag s={a.status} /></div>
      <div className="admin-grid-2">
        <section className="card stack">
          <dl className="kv">
            <div><dt>เลขบัญชี</dt><dd className="mono">{a.accountNumber} <button type="button" className="icon-btn" aria-label="คัดลอก" onClick={async () => (await copyText(a.accountNumber)) && toast('คัดลอกแล้ว')}><IconCopy size={16} /></button></dd></div>
            <div><dt>เงินในบัญชี</dt><dd className="strong">{baht(a.accountBalance)}</dd></div>
            <div><dt>เงินสดในมือ</dt><dd>{baht(a.cashBalance)}</dd></div>
            <div><dt>สร้างเมื่อ</dt><dd>{thaiDateTime(a.createdAt)}</dd></div>
            <div><dt>PIN</dt><dd>{a.mustChangePin ? 'รอผู้ใช้เปลี่ยน PIN ครั้งแรก' : 'ตั้งค่าแล้ว'}{a.locked && <span className="tag tag-red">ล็อกชั่วคราว</span>}</dd></div>
          </dl>
          <div className="row-2">
            <button type="button" className={`btn ${a.status === 'active' ? 'btn-red' : 'btn-green'}`} onClick={() => setStatusModal(true)}>{a.status === 'active' ? 'ระงับบัญชี' : 'เปิดใช้งานบัญชี'}</button>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={resetPin}>รีเซ็ต PIN / ปลดล็อก</button>
          </div>
          <DeleteAccountButton account={a} />
        </section>
        <AdjustForm account={a} onDone={load} />
      </div>
      <section className="card"><h2>ธุรกรรมของบัญชีนี้</h2><TxnTable items={d.transactions} perspective={a.id} /></section>
      <section className="card"><h2>ประวัติการดำเนินการของผู้ดูแล</h2>
        {d.auditLogs.length === 0 ? <p className="muted">ยังไม่มี</p> : <ul className="plain-list">{d.auditLogs.map((l) => (
          <li key={l.id}><div><strong>{l.action}</strong> · {l.username || 'ระบบ'}<div className="small">{l.description}</div></div><span className="small muted">{thaiDateTime(l.created_at)}</span></li>
        ))}</ul>}
      </section>

      <Modal open={statusModal} onClose={() => !busy && setStatusModal(false)} title={target === 'suspended' ? 'ระงับบัญชี' : 'เปิดใช้งานบัญชี'}>
        <div className="stack">
          <p>{target === 'suspended' ? 'ผู้ใช้จะถูกออกจากระบบทันทีและไม่สามารถเข้าสู่ระบบหรือรับโอนได้' : 'ผู้ใช้จะกลับมาใช้งานได้ตามปกติ'}</p>
          <div className="field"><label htmlFor="st-reason">เหตุผล</label><textarea id="st-reason" className="input textarea" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
          <ErrorText>{err}</ErrorText>
          <div className="row-2"><button type="button" className="btn btn-ghost" onClick={() => setStatusModal(false)}>ยกเลิก</button>
            <button type="button" className={`btn ${target === 'suspended' ? 'btn-red' : 'btn-green'}`} disabled={busy || reason.trim().length < 3} onClick={changeStatus}>{busy ? <Spinner /> : 'ยืนยัน'}</button></div>
        </div>
      </Modal>
      <Modal open={!!tempPin} onClose={() => setTempPin(null)} title="PIN ชั่วคราว">
        <div className="stack center">
          <p>แจ้ง PIN นี้ให้เจ้าของบัญชี ผู้ใช้ต้องเปลี่ยน PIN เมื่อเข้าสู่ระบบครั้งถัดไป</p>
          <div className="confirm-amount mono">{tempPin}</div>
          <button type="button" className="btn btn-blue" onClick={async () => (await copyText(tempPin)) && toast('คัดลอก PIN แล้ว')}><IconCopy size={18} /> คัดลอก</button>
        </div>
      </Modal>
    </div>
  );
}
