import { IconDeposit, IconTransfer, IconSliders, IconWallet } from './Icons.jsx';
import { baht, thaiDateTime } from '../format.js';

export const KIND_STYLE = {
  deposit: { cls: 'ic-yellow', Icon: IconDeposit, label: 'ฝากเงิน' },
  transfer_in: { cls: 'ic-mint', Icon: IconDeposit, label: 'รับโอน' },
  transfer_out: { cls: 'ic-blue', Icon: IconTransfer, label: 'โอนออก' },
  adjust_in: { cls: 'ic-beige', Icon: IconSliders, label: 'ปรับยอด (เพิ่ม)' },
  adjust_out: { cls: 'ic-beige', Icon: IconSliders, label: 'ปรับยอด (หัก)' },
  opening: { cls: 'ic-beige', Icon: IconWallet, label: 'ยอดเปิดบัญชี' },
};

export function TxnItem({ item, onClick }) {
  const s = KIND_STYLE[item.kind] || KIND_STYLE.deposit;
  const green = ['transfer_in', 'adjust_in', 'opening'].includes(item.kind);
  return (
    <button type="button" className="txn-item" onClick={() => onClick?.(item)}>
      <span className={`txn-icon ${s.cls}`}><s.Icon size={26} /></span>
      <span className="txn-main">
        <span className="txn-title">{item.title}</span>
        <span className="txn-sub">{thaiDateTime(item.createdAt)}{item.wallet === 'cash' ? ' · เงินสด' : ''}</span>
      </span>
      <span className={`txn-amount ${green ? 'pos' : ''}`}>{baht(item.amount, { sign: true })}</span>
    </button>
  );
}
