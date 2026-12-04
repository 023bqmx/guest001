import { Modal } from './ui.jsx';
import { KIND_STYLE } from './TxnItem.jsx';
import { baht, thaiDateTime } from '../format.js';

export function TxnDetail({ item, onClose }) {
  if (!item) return null;
  const s = KIND_STYLE[item.kind] || KIND_STYLE.deposit;
  return (
    <Modal open onClose={onClose} title="รายละเอียดรายการ" className="sheet">
      <div className="detail-hero">
        <span className={`txn-icon big ${s.cls}`}><s.Icon size={34} /></span>
        <div className="detail-amount">{baht(item.amount, { sign: true })}</div>
        <div className="muted">{item.title}</div>
      </div>
      <dl className="kv">
        <div><dt>ประเภท</dt><dd>{s.label}</dd></div>
        <div><dt>วันที่และเวลา</dt><dd>{thaiDateTime(item.createdAt)}</dd></div>
        {item.counterpart && <div><dt>{item.kind === 'transfer_out' ? 'ผู้รับ' : 'ผู้โอน'}</dt><dd>{item.counterpart.name}<br /><span className="muted mono">{item.counterpart.accountNumber}</span></dd></div>}
        {item.note && <div><dt>{item.kind.startsWith('adjust') ? 'เหตุผล' : 'หมายเหตุ'}</dt><dd>{item.note}</dd></div>}
        <div><dt>ยอดเงินในบัญชีหลังรายการ</dt><dd>{baht(item.accountAfter)}</dd></div>
        <div><dt>เงินสดในมือหลังรายการ</dt><dd>{baht(item.cashAfter)}</dd></div>
        <div><dt>เลขที่อ้างอิง</dt><dd className="mono small">{item.ref}</dd></div>
      </dl>
    </Modal>
  );
}
