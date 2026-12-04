const TZ = 'Asia/Bangkok';
export function baht(n, { sign = false } = {}) {
  const abs = Math.abs(n);
  const s = abs.toLocaleString('th-TH', { minimumFractionDigits: abs % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const prefix = sign ? (n > 0 ? '+' : n < 0 ? '-' : '') : n < 0 ? '-' : '';
  return `${prefix}฿${s}`;
}
export const thaiDate = (iso) => new Date(iso).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric', timeZone: TZ });
export const thaiTime = (iso) => new Date(iso).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', timeZone: TZ }) + ' น.';
export const thaiDateTime = (iso) => `${thaiDate(iso)} · ${thaiTime(iso)}`;
export const dateKey = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: TZ });

/** Formats digits as 000-0-00000-0 while typing. */
export function maskAccount(v) {
  const d = String(v).replace(/\D/g, '').slice(0, 10);
  const parts = [d.slice(0, 3), d.slice(3, 4), d.slice(4, 9), d.slice(9, 10)].filter(Boolean);
  return parts.join('-');
}
export const digitsOnly = (v) => String(v).replace(/\D/g, '');

/** Sanitises an amount input: digits, one dot, up to 2 decimals. */
export function cleanAmount(v) {
  let s = String(v).replace(/[^\d.]/g, '');
  const i = s.indexOf('.');
  if (i >= 0) s = s.slice(0, i + 1) + s.slice(i + 1).replace(/\./g, '').slice(0, 2);
  s = s.replace(/^0+(?=\d)/, '');
  return s.slice(0, 12);
}
export const amountNum = (s) => (s === '' || s === '.' ? 0 : Number(s));
export const withCommas = (s) => {
  if (!s) return '';
  const [a, b] = s.split('.');
  return Number(a || 0).toLocaleString('en-US') + (b !== undefined ? '.' + b : '');
};

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy'); ta.remove(); return ok;
  }
}
