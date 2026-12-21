// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// A long table made easy to go through: a filter on the text of each row, columns sorted by a tap on their heading, and pages.
import { useMemo, useState } from 'react';
import { normName } from '../core/stats/archive';
import { useApp } from './app-state';

export type SortDir = 'asc' | 'desc';
export interface Column<T> {
  key: string;
  /** Value to sort by; a column without it cannot be sorted. */
  sort?: (row: T) => string | number;
}

const PAGE_SIZES = [5, 10, 25, 50] as const;

/** Filter, sort and page the rows. `text` gives what the filter searches in a row. */
export function useTableView<T>(rows: readonly T[], columns: readonly Column<T>[], text: (row: T) => string, initial: { key: string; dir: SortDir }, pinned?: (row: T) => boolean) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState(initial);
  // rows to keep on top (a team just made) until the user sorts the table himself
  const [touched, setTouched] = useState(false);
  const [page, setPage] = useState(0);
  const [size, setSize] = useState<number>(PAGE_SIZES[0]);
  const shown = useMemo(() => {
    const words = normName(query).split(' ').filter(Boolean);
    const kept = words.length === 0 ? [...rows] : rows.filter((r) => { const hay = normName(text(r)); return words.every((w) => hay.includes(w)); });
    const by = columns.find((c) => c.key === sort.key)?.sort;
    if (by) {
      kept.sort((a, b) => {
        const x = by(a), y = by(b);
        const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' });
        return sort.dir === 'asc' ? c : -c;
      });
    }
    if (pinned && !touched) return [...kept.filter(pinned), ...kept.filter((r) => !pinned(r))];
    return kept;
  }, [rows, columns, text, query, sort, pinned, touched]);
  const pages = Math.max(1, Math.ceil(shown.length / size));
  const current = Math.min(page, pages - 1);
  return {
    query, setQuery: (q: string) => { setQuery(q); setPage(0); },
    sort, sortBy: (key: string) => { setTouched(true); setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' })); setPage(0); },
    page: current, pages, setPage, size, setSize: (n: number) => { setSize(n); setPage(0); },
    total: rows.length, found: shown.length, all: shown,
    rows: shown.slice(current * size, current * size + size),
  };
}
export type TableView<T> = ReturnType<typeof useTableView<T>>;

/** The filter above a table, with how many rows it keeps. */
export function TableFilter<T>({ view, label }: { view: TableView<T>; label: string }) {
  const { t } = useApp();
  return (
    <div className="table-filter">
      <label>{label}
        <input type="search" value={view.query} onChange={(e) => view.setQuery(e.target.value)} data-table-filter="true" />
      </label>
      <span className="muted" role="status">{view.query ? t('tableFound', { n: view.found, total: view.total }) : t('tableTotal', { total: view.total })}</span>
    </div>
  );
}

/** A column heading that sorts the table; the order is said in words and with an arrow. */
export function SortHeader<T>({ view, column, children }: { view: TableView<T>; column: string; children: React.ReactNode }) {
  const active = view.sort.key === column;
  const dir = active ? view.sort.dir : null;
  return (
    <th scope="col" aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : 'none'}>
      <button type="button" className="sort-head" onClick={() => view.sortBy(column)} data-sort={column}>
        {children}<span aria-hidden="true">{dir === 'asc' ? ' ▲' : dir === 'desc' ? ' ▼' : ' ↕'}</span>
      </button>
    </th>
  );
}

/** Pages under a table: previous, which page, next, and how many rows per page. Hidden when everything fits. */
export function TablePager<T>({ view }: { view: TableView<T> }) {
  const { t } = useApp();
  if (view.found <= PAGE_SIZES[0]) return null;
  return (
    <div className="table-pager" data-table-pager="true">
      <button type="button" disabled={view.page === 0} onClick={() => view.setPage(view.page - 1)} aria-label={t('tablePrev')} data-page="prev">{'←'}</button>
      <span>{t('tablePage', { n: view.page + 1, total: view.pages })}</span>
      <button type="button" disabled={view.page >= view.pages - 1} onClick={() => view.setPage(view.page + 1)} aria-label={t('tableNext')} data-page="next">{'→'}</button>
      <label>{t('tableRows')}
        <select value={view.size} onChange={(e) => view.setSize(Number(e.target.value))}>
          {PAGE_SIZES.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
    </div>
  );
}
