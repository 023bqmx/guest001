import { useEffect, useState } from 'react';
import { adminApi } from '../api.js';
import { thaiDateTime } from '../format.js';
import { Spinner, ErrorText } from '../components/ui.jsx';

export function AuditPage() {
  const [items, setItems] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { adminApi.get('/audit-logs').then((r) => setItems(r.items)).catch((e) => setErr(e.message)); }, []);
  return (
    <div className="stack-lg">
      <h1 className="admin-title">Audit Logs</h1>
      <p className="muted small">บันทึกการดำเนินการของผู้ดูแลทั้งหมด (แก้ไขหรือลบไม่ได้)</p>
      <ErrorText>{err}</ErrorText>
      {!items ? <div className="center pad"><Spinner /></div> : (
        <div className="card table-wrap">
          <table className="table">
            <thead><tr><th>เวลา</th><th>ผู้ดูแล</th><th>การดำเนินการ</th><th>บัญชีเป้าหมาย</th><th>รายละเอียด</th><th>IP</th></tr></thead>
            <tbody>{items.map((l) => (
              <tr key={l.id}>
                <td data-label="เวลา">{thaiDateTime(l.created_at)}</td>
                <td data-label="ผู้ดูแล">{l.username || '—'}</td>
                <td data-label="การดำเนินการ"><span className="tag tag-beige">{l.action}</span></td>
                <td data-label="บัญชี">{l.account_number ? <><span className="mono">{l.account_number}</span><div className="small muted">{l.full_name}</div></> : '—'}</td>
                <td data-label="รายละเอียด">{l.description || '—'}</td>
                <td data-label="IP" className="small muted">{l.ip || '—'}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
