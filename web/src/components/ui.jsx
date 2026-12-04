import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { IconBack, IconEye, IconEyeOff, IconX, IconCheck } from './Icons.jsx';

const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((message, type = 'ok') => {
    const id = Math.random();
    setItems((x) => [...x, { id, message, type }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 3200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => <div key={t.id} className={`toast toast-${t.type}`}>{t.type === 'ok' ? <IconCheck size={18} /> : <IconX size={18} />}{t.message}</div>)}
      </div>
    </ToastCtx.Provider>
  );
}

export function PageHeader({ title, back = -1, right, onBack }) {
  const nav = useNavigate();
  return (
    <header className="page-header">
      <button type="button" className="round-btn" onClick={() => (onBack ? onBack() : nav(back))} aria-label="ย้อนกลับ"><IconBack /></button>
      <h1>{title}</h1>
      <div className="page-header-right">{right}</div>
    </header>
  );
}

export function Modal({ open, onClose, title, children, className = '' }) {
  const ref = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // Depends on `open` only: parents pass a new onClose every render, and re-running this
  // on each keystroke used to steal focus from the input being typed in.
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onCloseRef.current?.();
    window.addEventListener('keydown', onKey);
    const root = ref.current;
    (root?.querySelector('input,textarea,select') || root?.querySelector('button'))?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`modal ${className}`} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        {title && <div className="modal-head"><h2>{title}</h2>{onClose && <button type="button" className="icon-btn" onClick={onClose} aria-label="ปิด"><IconX /></button>}</div>}
        {children}
      </div>
    </div>
  );
}

export function PinInput({ value, onChange, label = 'PIN', autoFocus, id = 'pin', placeholder = '••••••' }) {
  const [show, setShow] = useState(false);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="input-wrap">
        <input id={id} className="input pin-input" type={show ? 'text' : 'password'} inputMode="numeric" autoComplete="off"
          maxLength={6} value={value} placeholder={placeholder} autoFocus={autoFocus}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))} />
        <button type="button" className="input-icon-btn" onClick={() => setShow((s) => !s)} aria-label={show ? 'ซ่อน PIN' : 'แสดง PIN'}>
          {show ? <IconEyeOff size={22} /> : <IconEye size={22} />}
        </button>
      </div>
    </div>
  );
}

export const Spinner = () => <span className="spinner" aria-label="กำลังโหลด" />;
export const ErrorText = ({ children }) => (children ? <p className="error-text" role="alert">{children}</p> : null);
export const Empty = ({ children }) => <div className="empty">{children}</div>;
