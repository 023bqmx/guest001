import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminApi } from '../api.js';
import { baht } from '../format.js';
import { Spinner, ErrorText } from '../components/ui.jsx';
import { StatusTag } from './common.jsx';
import { IconSearch, IconUserPlus, IconLock } from '../components/Icons.jsx';

export function AccountsPage() {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [items, setItems] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    const t = setTimeout(() => {
      adminApi.get(`/accounts?${new URLSearchParams({ q, status })}`).then((r) => setItems(r.items)).catch((e) => setErr(e.message));
    }, 250);
    return () => clearTimeout(t);
  }, [q, status]);
  return (
    <div className="stack-lg">
      <div className="title-row"><h1 className="admin-title">จัดการบัญชี</h1><Link to="/admin/create" className="btn btn-green"><IconUserPlus size={20} /> สร้างบัญชีใหม่</Link></div>
      <div className="toolbar">
        <div className="search"><IconSearch size={20} /><input className="input" placeholder="ค้นหาชื่อ หรือ เลขบัญชี" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select className="input select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="กรองสถานะ">
          <option value="all">ทุกสถานะ</option><option value="active">ใช้งาน</option><option value="suspended">ระงับ</option>
        </select>
      </div>
      <ErrorText>{err}</ErrorText>
      {items === null ? <div className="center pad"><Spinner /></div> : (
        <div className="card table-wrap">
          <table className="table">
            <thead><tr><th>เลขบัญชี</th><th>ชื่อเจ้าของบัญชี</th><th className="num">เงินในบัญชี</th><th className="num">เงินสดในมือ</th><th>สถานะ</th><th /></tr></thead>
            <tbody>
              {items.length === 0 && <tr><td colSpan={6} className="muted center">ไม่พบบัญชี</td></tr>}
              {items.map((a) => (
                <tr key={a.id}>
                  <td data-label="เลขบัญชี" className="mono">{a.accountNumber}</td>
                  <td data-label="ชื่อ">{a.fullName}{a.locked && <span className="small tag tag-red"><IconLock size={12} /> ล็อก</span>}</td>
                  <td data-label="เงินในบัญชี" className="num strong">{baht(a.accountBalance)}</td>
                  <td data-label="เงินสด" className="num">{baht(a.cashBalance)}</td>
                  <td data-label="สถานะ"><StatusTag s={a.status} /></td>
                  <td><Link className="btn btn-ghost btn-sm" to={`/admin/accounts/${a.id}`}>ดูรายละเอียด</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
