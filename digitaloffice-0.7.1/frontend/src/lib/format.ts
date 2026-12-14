const inrFmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 });

export const inr = (n: number | string | null | undefined) => inrFmt.format(Number(n ?? 0));

export const num = (n: number | string | null | undefined, digits = 2) =>
  Number(n ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: digits });

/** Local date as YYYY-MM-DD (not UTC). */
export function isoDate(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function firstOfMonth(d: Date = new Date()): string {
  return isoDate(new Date(d.getFullYear(), d.getMonth(), 1));
}

export function displayDate(iso?: string): string {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}-${m}-${y}`;
}
