import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useSession, useBalanceStream } from '../session.jsx';
import { baht, copyText } from '../format.js';
import { Smiley, Cloud, IconLogout, IconCopy, IconDatabase, IconWallet, IconDeposit, IconTransfer, IconLock } from '../components/Icons.jsx';
import { TxnItem } from '../components/TxnItem.jsx';
import { TxnDetail } from '../components/TxnDetail.jsx';
import { useToast, Empty, Spinner } from '../components/ui.jsx';

export function DashboardPage() {
  const { user, refresh, logout } = useSession();
  const toast = useToast();
  const nav = useNavigate();
  const [items, setItems] = useState(null);
  const [detail, setDetail] = useState(null);

  const load = useCallback(async () => {
    try { setItems((await api.get('/me/transactions?limit=5')).items); } catch { setItems([]); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const onLive = useCallback((d) => {
    refresh(); load();
    if (d?.received) toast(`ได้รับเงินโอน ${baht(d.received / 100)}`);
  }, [refresh, load, toast]);
  useBalanceStream(onLive);

  const copy = async () => { if (await copyText(user.accountNumber)) toast('คัดลอกเลขบัญชีแล้ว'); };
  const doLogout = async () => { await logout(); nav('/login', { replace: true }); };

  return (
    <div className="dashboard">
      <section className="sky-hero dash-hero">
        <Cloud className="cloud cloud-a" /><Cloud className="cloud cloud-c" />
        <div className="dash-top">
          <div className="avatar"><Smiley size={64} /></div>
          <div className="hello"><span className="muted">สวัสดี</span><strong>{user.fullName}</strong></div>
          <button type="button" className="round-btn" onClick={doLogout} aria-label="ออกจากระบบ"><IconLogout size={26} /></button>
        </div>
        <div className="acc-pill">
          <span className="muted">เลขบัญชี</span>
          <strong className="acc-num">{user.accountNumber}</strong>
          <button type="button" className="round-btn small" onClick={copy} aria-label="คัดลอกเลขบัญชี"><IconCopy size={20} /></button>
        </div>
      </section>

      <section className="balance-grid">
        <div className="balance-card bc-yellow">
          <div className="bc-label"><IconDatabase size={22} /> เงินในบัญชี</div>
          <div className="bc-amount">{baht(user.accountBalance)}</div>
          <div className="bc-sub">ใช้โอนและทำรายการได้</div>
        </div>
        <div className="balance-card bc-mint">
          <div className="bc-label"><IconWallet size={22} /> เงินสดในมือ</div>
          <div className="bc-amount">{baht(user.cashBalance)}</div>
          <div className="bc-sub">ฝากเข้าบัญชีได้</div>
        </div>
      </section>

      <section className="action-grid">
        <Link to="/deposit" className="action-btn ab-green"><IconDeposit size={40} /><strong>ฝากเงิน</strong><span>เงินสด → บัญชี</span></Link>
        <Link to="/transfer" className="action-btn ab-blue"><IconTransfer size={40} /><strong>โอนเงิน</strong><span>ถึงเพื่อนสมาชิก</span></Link>
      </section>

      <section className="section">
        <div className="section-head"><h2>รายการล่าสุด</h2><Link to="/history" className="see-all">ดูทั้งหมด</Link></div>
        {items === null ? <div className="center pad"><Spinner /></div>
          : items.length === 0 ? <Empty>ยังไม่มีรายการ</Empty>
          : <div className="txn-list">{items.map((t) => <TxnItem key={t.id} item={t} onClick={setDetail} />)}</div>}
        <Link to="/change-pin" className="btn btn-ghost change-pin-link"><IconLock size={20} /> เปลี่ยน PIN</Link>
      </section>
      <TxnDetail item={detail} onClose={() => setDetail(null)} />
    </div>
  );
}
