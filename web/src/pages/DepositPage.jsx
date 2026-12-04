import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, newIdemKey } from '../api.js';
import { useSession } from '../session.jsx';
import { baht, cleanAmount, amountNum, withCommas } from '../format.js';
import { PageHeader, Modal, ErrorText, Spinner, useToast } from '../components/ui.jsx';
import { PiggyBank, IconCheck } from '../components/Icons.jsx';

export function DepositPage() {
  const { user, setUser } = useSession();
  const toast = useToast();
  const nav = useNavigate();
  const [amount, setAmount] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [result, setResult] = useState(null);
  const [idem, setIdem] = useState(newIdemKey);

  const n = amountNum(amount);
  const over = n > user.cashBalance;
  const noCash = user.cashBalance <= 0;
  const valid = n > 0 && !over && !noCash;
  const after = useMemo(() => ({ cash: Math.round((user.cashBalance - (valid ? n : 0)) * 100) / 100, acc: Math.round((user.accountBalance + (valid ? n : 0)) * 100) / 100 }), [n, valid, user]);

  const quick = (v) => setAmount(cleanAmount(String(v === 'all' ? user.cashBalance : v)));

  const submit = async () => {
    setBusy(true); setErr('');
    try {
      const r = await api.post('/deposit', { amount, idempotencyKey: idem });
      setUser(r.user);
      setResult(r);
      setConfirm(false);
      setAmount('');
      setIdem(newIdemKey());
      toast('ฝากเงินสำเร็จ');
    } catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  };

  return (
    <div className="page">
      <PageHeader title="ฝากเงินเข้าบัญชี" back="/" />
      <div className="card hero-card">
        <PiggyBank size={150} />
        <div className="muted">เงินสดในมือที่ฝากได้</div>
        <div className="hero-amount">{baht(user.cashBalance)}</div>
      </div>

      <div className="field">
        <label htmlFor="dep-amt" className="label-strong">จำนวนเงินที่ต้องการฝาก</label>
        <div className={`amount-input ${over ? 'invalid' : ''}`}>
          <span>฿</span>
          <input id="dep-amt" inputMode="decimal" placeholder="0" value={withCommas(amount)} disabled={noCash}
            onChange={(e) => setAmount(cleanAmount(e.target.value))} />
        </div>
        {over && <p className="error-text">ฝากเกินยอดเงินสดที่มีไม่ได้</p>}
        {noCash && <p className="muted small">ไม่มีเงินสดในมือให้ฝาก</p>}
      </div>
      <div className="chips">
        {[100, 500, 1000].map((v) => <button type="button" key={v} className="chip" disabled={noCash || v > user.cashBalance} onClick={() => quick(v)}>{v.toLocaleString()}</button>)}
        <button type="button" className="chip" disabled={noCash} onClick={() => quick('all')}>ทั้งหมด</button>
      </div>

      <div className="card summary">
        <div className="sum-row"><span>จำนวนที่ฝาก</span><strong>{baht(valid ? n : 0)}</strong></div>
        <div className="sum-row"><span>เงินสดหลังฝาก</span><strong>{baht(after.cash)}</strong></div>
        <hr className="dashed" />
        <div className="sum-row big"><span>ยอดในบัญชีหลังฝาก</span><strong>{baht(after.acc)}</strong></div>
      </div>

      <button type="button" className="btn btn-green btn-lg btn-block" disabled={!valid} onClick={() => { setErr(''); setConfirm(true); }}>ตรวจสอบและฝากเงิน</button>

      <Modal open={confirm} onClose={() => !busy && setConfirm(false)} title="ยืนยันการฝากเงิน">
        <div className="stack">
          <div className="confirm-amount">{baht(n)}</div>
          <div className="card summary flat">
            <div className="sum-row"><span>เงินสดในมือ</span><strong>{baht(user.cashBalance)} → {baht(after.cash)}</strong></div>
            <div className="sum-row"><span>เงินในบัญชี</span><strong>{baht(user.accountBalance)} → {baht(after.acc)}</strong></div>
          </div>
          <ErrorText>{err}</ErrorText>
          <div className="row-2">
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => setConfirm(false)}>แก้ไข</button>
            <button type="button" className="btn btn-green" disabled={busy} onClick={submit}>{busy ? <Spinner /> : 'ยืนยันฝากเงิน'}</button>
          </div>
        </div>
      </Modal>

      <Modal open={!!result} onClose={() => setResult(null)}>
        {result && <div className="stack center">
          <div className="success-badge"><IconCheck size={40} /></div>
          <h2>ฝากเงินสำเร็จ</h2>
          <div className="confirm-amount">{baht(result.amount)}</div>
          <p className="muted">ยอดในบัญชี {baht(result.user.accountBalance)} · เงินสด {baht(result.user.cashBalance)}</p>
          <p className="small muted mono">อ้างอิง {result.ref}</p>
          <div className="row-2">
            <button type="button" className="btn btn-ghost" onClick={() => setResult(null)}>ฝากเพิ่ม</button>
            <button type="button" className="btn btn-blue" onClick={() => nav('/')}>กลับหน้าหลัก</button>
          </div>
        </div>}
      </Modal>
    </div>
  );
}
