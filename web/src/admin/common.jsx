import { baht, thaiDateTime } from '../format.js';

export const TYPE_LABEL = { deposit: 'ฝากเงิน', transfer: 'โอนเงิน', adjustment: 'ปรับยอด', opening: 'ยอดเปิดบัญชี' };
export const TYPE_CLS = { deposit: 'tag-yellow', transfer: 'tag-blue', adjustment: 'tag-beige', opening: 'tag-mint' };
export const STATUS_LABEL = { active: 'ใช้งาน', suspended: 'ระงับ', pending: 'รอพิจารณา', approved: 'อนุมัติแล้ว', rejected: 'ปฏิเสธ' };
export const STATUS_CLS = { active: 'tag-mint', suspended: 'tag-red', pending: 'tag-yellow', approved: 'tag-mint', rejected: 'tag-red' };

export const Tag = ({ cls, children }) => <span className={`tag ${cls}`}>{children}</span>;
export const StatusTag = ({ s }) => <Tag cls={STATUS_CLS[s]}>{STATUS_LABEL[s] || s}</Tag>;

const party = (p) => (p ? <><span>{p.name}</span><span className="mono small muted">{p.accountNumber}</span></> : <span className="muted">—</span>);

/** Transaction table; perspective (user id) adds +/- for the account being viewed. */
export function TxnTable({ items, perspective, compact }) {
  if (!items.length) return <p className="muted pad">ไม่มีรายการ</p>;
  return (
    <div className="table-wrap">
      <table className="table">
        <thead><tr><th>วันที่/เวลา</th><th>ประเภท</th><th>ผู้โอน / หักจาก</th><th>ผู้รับ / เข้าบัญชี</th><th className="num">จำนวนเงิน</th>{!compact && <th>รายละเอียด</th>}</tr></thead>
        <tbody>{items.map((t) => {
          const sign = perspective ? (t.receiver?.id === perspective ? 1 : -1) : 0;
          return (
            <tr key={t.id}>
              <td data-label="วันที่">{thaiDateTime(t.createdAt)}<div className="mono small muted">{t.ref}</div></td>
              <td data-label="ประเภท"><Tag cls={TYPE_CLS[t.type]}>{TYPE_LABEL[t.type]}</Tag></td>
              <td data-label="ผู้โอน"><div className="party">{party(t.sender)}</div></td>
              <td data-label="ผู้รับ"><div className="party">{party(t.receiver)}</div></td>
              <td data-label="จำนวน" className={`num strong ${sign > 0 ? 'pos' : sign < 0 ? 'neg' : ''}`}>{baht(sign ? sign * t.amount : t.amount, { sign: !!sign })}</td>
              {!compact && <td data-label="รายละเอียด">{t.description}{t.note && <div className="small muted">“{t.note}”</div>}{t.admin && <div className="small muted">โดย {t.admin}</div>}</td>}
            </tr>
          );
        })}</tbody>
      </table>
    </div>
  );
}
