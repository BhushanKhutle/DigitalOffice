import { useEffect, useMemo, useState } from 'react';

/** Client-side pagination for already-filtered lists. Resets to page 1 when the list changes size. */
export function usePaged<T>(items: T[], pageSize = 25) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  useEffect(() => {
    if (page > pages) setPage(1);
  }, [pages, page]);
  const slice = useMemo(() => items.slice((page - 1) * pageSize, page * pageSize), [items, page, pageSize]);
  return { slice, page, pages, setPage, total: items.length, pageSize };
}

export function Pager({ page, pages, setPage, total, pageSize }: {
  page: number; pages: number; setPage: (p: number) => void; total: number; pageSize: number;
}) {
  if (total <= pageSize) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-3 py-3 text-xs text-slate-500">
      <span>{from}-{to} of {total}</span>
      <div className="flex items-center gap-1">
        <button className="min-h-10 min-w-10 rounded px-3 py-2 hover:bg-slate-100 disabled:opacity-40" disabled={page === 1} onClick={() => setPage(1)}>&laquo;</button>
        <button className="min-h-10 min-w-10 rounded px-3 py-2 hover:bg-slate-100 disabled:opacity-40" disabled={page === 1} onClick={() => setPage(page - 1)}>Prev</button>
        <span className="px-2">Page {page} / {pages}</span>
        <button className="min-h-10 min-w-10 rounded px-3 py-2 hover:bg-slate-100 disabled:opacity-40" disabled={page === pages} onClick={() => setPage(page + 1)}>Next</button>
        <button className="min-h-10 min-w-10 rounded px-3 py-2 hover:bg-slate-100 disabled:opacity-40" disabled={page === pages} onClick={() => setPage(pages)}>&raquo;</button>
      </div>
    </div>
  );
}

/** Sortable column state helper. */
export function useSort<T>(items: T[], initial: { key: keyof T; dir: 'asc' | 'desc' }) {
  const [sort, setSort] = useState(initial);
  const sorted = useMemo(() => {
    const copy = [...items];
    copy.sort((a, b) => {
      const x = a[sort.key] as unknown;
      const y = b[sort.key] as unknown;
      const nx = typeof x === 'number' ? x : Number.NaN;
      const ny = typeof y === 'number' ? y : Number.NaN;
      const cmp = !Number.isNaN(nx) && !Number.isNaN(ny) ? nx - ny : String(x ?? '').localeCompare(String(y ?? ''));
      return sort.dir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [items, sort]);
  const toggle = (key: keyof T) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }));
  const indicator = (key: keyof T) => (sort.key === key ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : '');
  return { sorted, toggle, indicator };
}
