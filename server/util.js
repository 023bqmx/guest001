import crypto from 'node:crypto';

export class AppError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Parse a baht amount ("1,234.50" or number) into integer satang. */
export function toSatang(value) {
  const s = String(value ?? '').replace(/,/g, '').trim();
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(s)) throw new AppError(400, 'จำนวนเงินไม่ถูกต้อง', 'INVALID_AMOUNT');
  const [b, f = ''] = s.split('.');
  const satang = Number(b) * 100 + Number((f + '00').slice(0, 2));
  if (!Number.isSafeInteger(satang) || satang <= 0) throw new AppError(400, 'จำนวนเงินต้องมากกว่า 0', 'INVALID_AMOUNT');
  return satang;
}

export const toBaht = (satang) => satang / 100;

/** 10-digit account number; last digit is a Luhn check digit. */
export function luhnDigit(nine) {
  let sum = 0;
  for (let i = 0; i < nine.length; i++) {
    let d = Number(nine[nine.length - 1 - i]);
    if (i % 2 === 0) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return String((10 - (sum % 10)) % 10);
}
export function isValidAccountNumber(acc) {
  return /^\d{10}$/.test(acc) && luhnDigit(acc.slice(0, 9)) === acc[9];
}
export function randomAccountNumber() {
  let nine = String(crypto.randomInt(1, 10));
  for (let i = 0; i < 8; i++) nine += crypto.randomInt(0, 10);
  return nine + luhnDigit(nine);
}
export function normalizeAccountNumber(input) {
  return String(input ?? '').replace(/[\s-]/g, '');
}
export function formatAccountNumber(acc) {
  return `${acc.slice(0, 3)}-${acc.slice(3, 4)}-${acc.slice(4, 9)}-${acc.slice(9)}`;
}

export function newRef(prefix = 'TX') {
  const d = new Date();
  const ymd = d.toISOString().slice(0, 10).replace(/-/g, '');
  return `${prefix}${ymd}${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
}

export const nowMs = () => Date.now();
