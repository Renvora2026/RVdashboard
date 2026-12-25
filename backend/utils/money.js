// Exact integer-paise money helpers to avoid IEEE-754 floating-point drift

export const toPaise = (amount) => {
  if (amount === undefined || amount === null || amount === '') return 0;
  const cleaned = String(amount).trim().replace(/,/g, '');
  if (!cleaned) return 0;
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return NaN;
  return Math.round(num * 100);
};

export const fromPaise = (paise) => {
  const safe = Number(paise || 0);
  return Number((safe / 100).toFixed(2));
};

// Format paise as a DECIMAL(12,2) string suitable for MySQL writes
export const paiseToDecimalString = (paise) => (Number(paise || 0) / 100).toFixed(2);

export const isNonNegativeAmount = (amount) => {
  const p = toPaise(amount);
  return Number.isFinite(p) && p >= 0;
};

export const isPositiveAmount = (amount) => {
  const p = toPaise(amount);
  return Number.isFinite(p) && p > 0;
};

// Compute IST YYYY-MM-DD string consistently across all finance modules
export const getIndiaDateString = (date = new Date()) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);

export const normalizeDateString = (value) => {
  if (!value) return null;
  const part = String(value).split('T')[0];
  return /^\d{4}-\d{2}-\d{2}$/.test(part) ? part : null;
};

export const normalizeMonthString = (value) => {
  if (!value) return null;
  const s = String(value).trim();
  return /^\d{4}-\d{2}$/.test(s) ? s : null;
};
