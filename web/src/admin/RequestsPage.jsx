import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { adminApi } from '../api.js';
import { useAdmin } from './AdminContext.jsx';
import { thaiDateTime } from '../format.js';
import { Spinner, ErrorText, useToast } from '../components/ui.jsx';
import { StatusTag } from './common.jsx';

const FILTERS = [['all', 'ทั้งหมด'], ['pending', 'รอพิจารณา'], ['approved', 'อนุมัติแล้ว'], ['rejected', 'ปฏิเสธ']];

export function RequestsPage() {
  const { tick } = useAdmin();
  const toast = useToast();
  const [params] = useSearchParams();
  const focus = Number(params.get('focus')) || null;
  const [status, setStatus] = useState('all');
  const [items, setItems] = useState(null);
  const [err, setErr] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(() => adminApi.get(`/requests?status=${status}`).then((r) => setItems(r.items)).catch((e) => setErr(e.message)), [status]);
  useEffect(() => { load(); }, [load, tick]);
  useEffect(() => {
    if (focus && items) document.getElementById(`req-${focus}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [focus, items]);

  const act = async (id, action) => {
    setBusyId(id);
    try { await adminApi.post(`/requests/${id}/${action}`); toast(action === 'approve' ? 'อนุมัติคำขอแล้ว' : 'ปฏิเสธคำขอแล้ว'); load(); }
    catch (e) { toast(e.message, 'err'); } finally { setBusyId(null); }
  };

  return (
    <div className="stack-lg">
      <h1 className="admin-title">คำขอเปิดบัญชี</h1>
      <div className="filter-chips">{FILTERS.map(([k, l]) => <button type="button" key={k} className={`chip ${status === k ? 'active' : ''}`} onClick={() => setStatus(k)}>{l}</button>)}</div>
      <ErrorText>{err}</ErrorText>
      {items === null ? <div className="center pad"><Spinner /></div> : items.length === 0 ? <p className="muted">ไม่มีคำขอ</p> : (
        <div className="request-grid">
          {items.map((r) => (
            <article key={r.id} id={`req-${r.id}`} className={`card request-card ${focus === r.id ? 'focus' : ''}`}>
              <div className="title-row"><strong>#{r.id} {r.fullName}</strong><StatusTag s={r.status} /></div>
              <dl className="kv compact">
                <div><dt>เบอร์ติดต่อ</dt><dd>{r.phone}</dd></div>
                <div><dt>อีเมล</dt><dd>{r.email || '—'}</dd></div>
                <div><dt>วันที่ส่งคำขอ</dt><dd>{thaiDateTime(r.createdAt)}</dd></div>
                {r.details && <div><dt>รายละเอียด</dt><dd>{r.details}</dd></div>}
                {r.reviewedBy && <div><dt>พิจารณาโดย</dt><dd>{r.reviewedBy} · {thaiDateTime(r.reviewedAt)}</dd></div>}
                {r.account && <div><dt>บัญชีที่สร้าง</dt><dd><Link className="link mono" to={`/admin/accounts/${r.account.id}`}>{r.account.accountNumber}</Link></dd></div>}
              </dl>
              {!r.account && r.status !== 'rejected' && (
                <div className="btn-row">
                  {r.status === 'pending' && <button type="button" className="btn btn-sm btn-green" disabled={busyId === r.id} onClick={() => act(r.id, 'approve')}>อนุมัติ</button>}
                  {r.status === 'pending' && <button type="button" className="btn btn-sm btn-red" disabled={busyId === r.id} onClick={() => act(r.id, 'reject')}>ปฏิเสธ</button>}
                  <Link className="btn btn-sm btn-blue" to={`/admin/create?request=${r.id}`}>สร้างบัญชีจากคำขอ</Link>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
