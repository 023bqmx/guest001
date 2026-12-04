import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, newIdemKey } from '../api.js';
import { useSession } from '../session.jsx';
import { baht, cleanAmount, amountNum, withCommas, maskAccount, digitsOnly, thaiDateTime } from '../format.js';
import { PageHeader, PinInput, ErrorText, Spinner, useToast } from '../components/ui.jsx';
import { IconCheck, IconTransfer, Smiley } from '../components/Icons.jsx';

export function TransferPage() {
  const { user, setUser, refresh } = useSession();
  const toast = useToast();
  const nav = useNavigate();
  const [step, setStep] = useState('form'); // form | review | done
  const [acc, setAcc] = useState('');
  const [recipient, setRecipient] = useState(null);
  const [lookupErr, setLookupErr] = useState('');
  const [looking, setLooking] = useState(false);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [idem, setIdem] = useState(newIdemKey);
  const [result, setResult] = useState(null);

  const digits = digitsOnly(acc);
  useEffect(() => {
    setRecipient(null); setLookupErr('');
    if (digits.length !== 10) return;
    let cancelled = false;
    setLooking(true);
    api.post('/transfer/lookup', { accountNumber: digits })
      .then((r) => !cancelled && setRecipient(r))
      .catch((e) => !cancelled && setLookupErr(e.message))
      .finally(() => !cancelled && setLooking(false));
    return () => { cancelled = true; };
  }, [digits]);

  const n = amountNum(amount);
  const over = n > user.accountBalance;
  const valid = recipient && n > 0 && !over;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      const r = await api.post('/transfer', { toAccount: digits, amount, note: note.trim() || undefined, pin, idempotencyKey: idem });
      setUser(r.user); setResult(r); setStep('done'); setIdem(newIdemKey()); setPin('');
      toast('โอนเงินสำเร็จ');
    } catch (ex) {
      setPin('');
      if (ex.code === 'LOCKED' || ex.status === 401) { await refresh(); nav('/login', { replace: true }); return; }
      setErr(ex.message);
    } finally { setBusy(false); }
  };

  const reset = () => { setStep('form'); setAcc(''); setAmount(''); setNote(''); setResult(null); setErr(''); };

  if (step === 'done' && result) return (
    <div className="page">
      <div className="card success-card slip">
        <div className="success-badge"><IconCheck size={40} /></div>
        <h2>โอนเงินสำเร็จ</h2>
        <div className="confirm-amount">{baht(result.amount)}</div>
        <div className="slip-parties">
          <div><span className="muted small">จาก</span><strong>{user.fullName}</strong><span className="mono small">{user.accountNumber}</span></div>
          <IconTransfer size={26} />
          <div><span className="muted small">ถึง</span><strong>{result.recipient.fullName}</strong><span className="mono small">{result.recipient.accountNumber}</span></div>
        </div>
        {result.note && <p className="muted">หมายเหตุ: {result.note}</p>}
        <p className="small muted">{thaiDateTime(result.createdAt)} · อ้างอิง <span className="mono">{result.ref}</span></p>
        <p className="muted">ยอดคงเหลือ {baht(result.user.accountBalance)}</p>
        <div className="row-2">
          <button type="button" className="btn btn-ghost" onClick={reset}>โอนอีกครั้ง</button>
          <button type="button" className="btn btn-blue" onClick={() => nav('/')}>กลับหน้าหลัก</button>
        </div>
      </div>
    </div>
  );

  if (step === 'review') return (
    <div className="page">
      <PageHeader title="ยืนยันการโอนเงิน" onBack={() => { setStep('form'); setErr(''); setPin(''); }} />
      <form className="stack" onSubmit={submit}>
        <div className="card review-card">
          <div className="review-to">
            <div className="avatar small"><Smiley size={48} /></div>
            <div><span className="muted small">โอนให้</span><strong className="big-name">{recipient.fullName}</strong><span className="mono">{recipient.accountNumber}</span></div>
          </div>
          <hr className="dashed" />
          <div className="sum-row big"><span>จำนวนเงิน</span><strong>{baht(n)}</strong></div>
          {note.trim() && <div className="sum-row"><span>หมายเหตุ</span><strong>{note.trim()}</strong></div>}
          <div className="sum-row"><span>ยอดคงเหลือหลังโอน</span><strong>{baht(Math.round((user.accountBalance - n) * 100) / 100)}</strong></div>
        </div>
        <p className="muted small center">กรุณาตรวจสอบชื่อผู้รับให้ถูกต้องก่อนยืนยัน</p>
        <PinInput id="trf-pin" label="ยืนยันด้วย PIN" value={pin} onChange={setPin} autoFocus />
        <ErrorText>{err}</ErrorText>
        <div className="row-2">
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => { setStep('form'); setErr(''); }}>แก้ไข</button>
          <button className="btn btn-blue" disabled={busy || pin.length !== 6}>{busy ? <Spinner /> : 'ยืนยันโอนเงิน'}</button>
        </div>
      </form>
    </div>
  );

  return (
    <div className="page">
      <PageHeader title="โอนเงิน" back="/" />
      <div className="card pill-card"><span className="muted">ยอดในบัญชีที่โอนได้</span><strong>{baht(user.accountBalance)}</strong></div>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); if (valid) setStep('review'); }}>
        <div className="field">
          <label htmlFor="trf-acc" className="label-strong">เลขบัญชีผู้รับ</label>
          <input id="trf-acc" className="input" inputMode="numeric" placeholder="000-0-00000-0" value={acc} onChange={(e) => setAcc(maskAccount(e.target.value))} />
          {looking ? <p className="hint"><Spinner /> กำลังตรวจสอบ…</p>
            : recipient ? <p className="hint ok"><IconCheck size={18} /> ผู้รับ: <strong>{recipient.fullName}</strong></p>
            : lookupErr ? <p className="error-text">{lookupErr}</p>
            : <p className="hint">กรอกเลขบัญชี 10 หลัก แล้วชื่อผู้รับจะขึ้นให้</p>}
        </div>
        <div className="field">
          <label htmlFor="trf-amt" className="label-strong">จำนวนเงิน</label>
          <div className={`amount-input ${over ? 'invalid' : ''}`}>
            <span>฿</span>
            <input id="trf-amt" inputMode="decimal" placeholder="0" value={withCommas(amount)} onChange={(e) => setAmount(cleanAmount(e.target.value))} />
          </div>
          {over && <p className="error-text">ยอดเงินในบัญชีไม่เพียงพอ</p>}
        </div>
        <div className="field">
          <label htmlFor="trf-note" className="label-strong">หมายเหตุ <span className="muted normal">(ไม่บังคับ)</span></label>
          <input id="trf-note" className="input" maxLength={100} placeholder="เช่น ค่าข้าว ค่าของขวัญ" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        <button className="btn btn-blue btn-lg" disabled={!valid}>ตรวจสอบรายการ</button>
      </form>
    </div>
  );
}
