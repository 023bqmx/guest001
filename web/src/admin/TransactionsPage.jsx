import { useEffect, useState } from 'react';
import { adminApi } from '../api.js';
import { Spinner, ErrorText } from '../components/ui.jsx';
import { TxnTable } from './common.jsx';
import { IconSearch } from '../components/Icons.jsx';

const TYPES = [['all', 'ทั้งหมด'], ['deposit', 'ฝากเงิน'], ['transfer', 'โอน / รับโอน'], ['adjustment', 'ปรับยอด'], ['opening', 'ยอดเปิดบัญชี']];

export function TransactionsPage() {
  const [q, setQ] = useState('');
  const [type, setType] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { setPage(1); }, [q, type, from, to]);
  useEffect(() => {
    const t = setTimeout(() => {
      const p = new URLSearchParams({ q, type, page: String(page) });
      if (from) p.set('from', from);
      if (to) p.set('to', to);
      adminApi.get(`/transactions?${p}`).then((r) => { setD(r); setErr(''); }).catch((e) => setErr(e.message));
    }, 250);
    return () => clearTimeout(t);
  }, [q, type, from, to, page]);
  const pages = d ? Math.max(1, Math.ceil(d.total / d.pageSize)) : 1;
  return (
    <div className="stack-lg">
      <h1 className="admin-title">ธุรกรรมทั้งหมด</h1>
      <div className="toolbar">
        <div className="search"><IconSearch size={20} /><input className="input" placeholder="เลขบัญชี ชื่อเจ้าของบัญชี หรือเลขอ้างอิง" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select className="input select" value={type} onChange={(e) => setType(e.target.value)} aria-label="ประเภทธุรกรรม">{TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <label className="date-inline">ตั้งแต่<input type="date" className="input sm" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="date-inline">ถึง<input type="date" className="input sm" value={to} onChange={(e) => setTo(e.target.value)} /></label>
      </div>
      <ErrorText>{err}</ErrorText>
      {!d ? <div className="center pad"><Spinner /></div> : (
        <section className="card">
          <p className="small muted">พบ {d.total.toLocaleString()} รายการ</p>
          <TxnTable items={d.items} />
          {pages > 1 && <div className="pager">
            <button type="button" className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>ก่อนหน้า</button>
            <span>หน้า {page} / {pages}</span>
            <button type="button" className="btn btn-ghost btn-sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>ถัดไป</button>
          </div>}
        </section>
      )}
    </div>
  );
}
