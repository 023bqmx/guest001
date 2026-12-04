import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { thaiDate, dateKey } from '../format.js';
import { PageHeader, Empty, Spinner, ErrorText } from '../components/ui.jsx';
import { TxnItem } from '../components/TxnItem.jsx';
import { TxnDetail } from '../components/TxnDetail.jsx';
import { useBalanceStream } from '../session.jsx';

const FILTERS = [['all', 'ทั้งหมด'], ['deposit', 'ฝากเงิน'], ['in', 'รับโอน'], ['out', 'โอนออก'], ['adjust', 'ปรับยอด']];

export function HistoryPage() {
  const [type, setType] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [items, setItems] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [err, setErr] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  const [detail, setDetail] = useState(null);

  const query = useCallback((before) => {
    const p = new URLSearchParams({ type, limit: '30' });
    if (from) p.set('from', from);
    if (to) p.set('to', to);
    if (before) p.set('before', before);
    return api.get(`/me/transactions?${p}`);
  }, [type, from, to]);

  const load = useCallback(async () => {
    setErr('');
    try { const r = await query(); setItems(r.items); setHasMore(r.hasMore); } catch (e) { setErr(e.message); setItems([]); }
  }, [query]);
  useEffect(() => { setItems(null); load(); }, [load]);
  useBalanceStream(useCallback(() => load(), [load]));

  const more = async () => {
    setLoadingMore(true);
    try { const r = await query(items[items.length - 1].id); setItems([...items, ...r.items]); setHasMore(r.hasMore); } finally { setLoadingMore(false); }
  };

  const groups = [];
  for (const it of items || []) {
    const k = dateKey(it.createdAt);
    if (!groups.length || groups[groups.length - 1].k !== k) groups.push({ k, label: thaiDate(it.createdAt), items: [] });
    groups[groups.length - 1].items.push(it);
  }

  return (
    <div className="page">
      <PageHeader title="ประวัติธุรกรรม" back="/" />
      <div className="filter-chips" role="tablist">
        {FILTERS.map(([k, l]) => <button type="button" role="tab" aria-selected={type === k} key={k} className={`chip ${type === k ? 'active' : ''}`} onClick={() => setType(k)}>{l}</button>)}
      </div>
      <div className="date-filter">
        <label>ตั้งแต่<input type="date" className="input sm" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>ถึง<input type="date" className="input sm" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></label>
        {(from || to) && <button type="button" className="link" onClick={() => { setFrom(''); setTo(''); }}>ล้าง</button>}
      </div>
      <ErrorText>{err}</ErrorText>
      {items === null ? <div className="center pad"><Spinner /></div>
        : items.length === 0 ? <Empty>ไม่พบรายการตามเงื่อนไข</Empty>
        : groups.map((g) => (
          <section key={g.k} className="day-group">
            <h3 className="day-label">{g.label}</h3>
            <div className="txn-list">{g.items.map((t) => <TxnItem key={t.id} item={t} onClick={setDetail} />)}</div>
          </section>
        ))}
      {hasMore && <button type="button" className="btn btn-ghost btn-block" disabled={loadingMore} onClick={more}>{loadingMore ? <Spinner /> : 'โหลดเพิ่มเติม'}</button>}
      <TxnDetail item={detail} onClose={() => setDetail(null)} />
    </div>
  );
}
