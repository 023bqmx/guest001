import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { IconHeart } from './Icons.jsx';
import { Modal } from './ui.jsx';

// Pages that show the bottom tab bar; the heart sits above it there.
const NAV_PATHS = new Set(['/', '/deposit', '/transfer', '/history']);

function SupportModal({ open, onClose }) {
  return (
    <Modal open={open} onClose={onClose} title="สนับสนุนผู้พัฒนา" className="support-modal">
      <div className="stack support-body">
        <p className="center muted support-lead">ขอบคุณที่ใช้ Book Banking นะ ถ้าชอบแอปนี้ เลี้ยงขนมผู้พัฒนาได้ด้วยการสแกน QR ด้านล่างเลย</p>
        <div className="support-qr"><img src="/support-qr.png" alt="QR Code สำหรับสนับสนุนผู้พัฒนา" width="600" height="592" /></div>
        <p className="center strong support-thanks">ทุกการสนับสนุนคือกำลังใจ ขอบคุณมาก ๆ เลย 💛</p>
        <button type="button" className="btn btn-ghost" onClick={onClose}>ปิด</button>
      </div>
    </Modal>
  );
}

/** Floating "support the developer" heart, shown on every page. */
export function SupportFab() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const place = pathname.startsWith('/admin') ? 'in-admin' : NAV_PATHS.has(pathname) ? 'above-nav' : '';
  return (
    <>
      <button type="button" className={`fab-support ${place}`} onClick={() => setOpen(true)} aria-label="สนับสนุนผู้พัฒนา" title="สนับสนุนผู้พัฒนา"><IconHeart size={26} /></button>
      <SupportModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}
