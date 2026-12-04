import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminApi } from '../api.js';
import { useAdmin } from './AdminContext.jsx';
import { baht, thaiDateTime } from '../format.js';
import { Spinner, ErrorText } from '../components/ui.jsx';
import { TxnTable } from './common.jsx';
import { IconUsers, IconCheck, IconInbox, IconDatabase, IconBell, IconWallet } from '../components/Icons.jsx';

export function OverviewPage() {
  const { tick, notes } = useAdmin();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { adminApi.get('/overview').then(setD).catch((e) => setErr(e.message)); }, [tick, notes.unread]);
  if (err) return <ErrorText>{err}</ErrorText>;
  if (!d) return <div className="center pad"><Spinner /></div>;
  const stats = [
    ['บัญชีทั้งหมด', d.totalAccounts, IconUsers, 'ic-blue', '/admin/accounts'],
    ['บัญชีที่ใช้งาน', d.activeAccounts, IconCheck, 'ic-mint', '/admin/accounts'],
    ['คำขอเปิดบัญชีใหม่', d.pendingRequests, IconInbox, 'ic-yellow', '/admin/requests'],
    ['ยอดเงินในบัญชีรวม', baht(d.totalAccountBalance), IconDatabase, 'ic-yellow', '/admin/transactions'],
    ['เงินสดจำลองรวม', baht(d.totalCash), IconWallet, 'ic-mint', '/admin/accounts'],
    ['แจ้งเตือนที่ยังไม่อ่าน', d.unreadNotifications, IconBell, 'ic-beige', '/admin/requests'],
  ];
  return (
    <div className="stack-lg">
      <h1 className="admin-title">ภาพรวมระบบ</h1>
      <div className="stat-grid">
        {stats.map(([label, value, Icon, cls, to]) => (
          <Link to={to} key={label} className="stat-card"><span className={`txn-icon ${cls}`}><Icon size={24} /></span><div><span className="muted small">{label}</span><strong>{value}</strong></div></Link>
        ))}
      </div>
      <div className="admin-grid-2 wide-first">
        <section className="card">
          <div className="section-head"><h2>ธุรกรรมล่าสุด</h2><Link to="/admin/transactions" className="see-all">ดูทั้งหมด</Link></div>
          <TxnTable items={d.recentTransactions} compact />
        </section>
        <section className="card">
          <div className="section-head"><h2>แจ้งเตือนที่ยังไม่อ่าน</h2></div>
          {d.notifications.length === 0 ? <p className="muted">ไม่มีการแจ้งเตือนใหม่</p> : (
            <ul className="plain-list">{d.notifications.map((n) => (
              <li key={n.id}><Link to={`/admin/requests?focus=${n.ref_id}`}><strong>{n.message}</strong><span className="small muted">{thaiDateTime(n.created_at)}</span></Link></li>
            ))}</ul>
          )}
        </section>
      </div>
    </div>
  );
}
