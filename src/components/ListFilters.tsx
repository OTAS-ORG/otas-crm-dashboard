import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, RotateCcw, Search } from 'lucide-react';
import type { useListFilters } from '../hooks/useListFilters';
import { periods, type ListFilters, type Period } from '../utils/listFilters';

type Option = string | { value: string; label: string };
type Field = { key: keyof ListFilters; label: string; options: Option[] };
const control = 'block mt-1 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal text-slate-800 outline-none focus:ring-2 focus:ring-indigo-400';
const labelStyle = 'min-w-0 text-xs font-semibold text-slate-600';

export function FilterBar({ state, placeholder, fields }: {
  state: ReturnType<typeof useListFilters>;
  placeholder: string;
  fields: Field[];
}) {
  const { filters, period, change, selectPeriod, reset, invalid } = state;
  const year = Number(filters.dateFrom?.slice(0, 4)) || new Date().getFullYear();
  const choices: Field[] = [...fields, { key: 'currency', label: 'Currency', options: ['MMK', 'USD'] }];
  return (
    <section aria-label="Filters" className="mb-5 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 size-4 text-slate-400" />
          <input type="search" aria-label="Search records" placeholder={placeholder}
            className="w-full rounded-lg bg-slate-50 py-2.5 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-indigo-400"
            value={filters.search ?? ''} onChange={e => change({ search: e.target.value })} />
        </div>
        <button onClick={reset} className="flex items-center gap-1.5 text-sm font-semibold text-indigo-700 hover:underline">
          <RotateCcw className="size-4" />Reset all
        </button>
      </div>
      <div className={`grid grid-cols-2 gap-3 lg:grid-cols-3 ${choices.length === 6 ? 'xl:grid-cols-6' : 'xl:grid-cols-5'}`}>
        {choices.map(({ key, label, options }) => (
          <label key={key} className={labelStyle}>{label}
            <select aria-label={label} className={control} value={filters[key] ?? ''}
              onChange={e => change({ [key]: e.target.value })}>
              <option value="">All</option>
              {options.map(option => typeof option === 'string'
                ? <option key={option}>{option}</option>
                : <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-3 border-t border-slate-100 pt-3">
        <label className={labelStyle + ' grow sm:max-w-48'}>Date range
          <select className={control} aria-label="Date range" value={period}
            onChange={e => selectPeriod(e.target.value as Period)}>
            {periods.map(p => <option key={p}>{p}</option>)}
          </select>
        </label>
        <div className="flex h-10 items-center gap-1 rounded-lg border border-slate-200 text-sm text-slate-700">
          <button aria-label="Previous year" className="p-2 hover:text-indigo-600" disabled={year <= 1000}
            onClick={() => selectPeriod('Year', year - 1)}><ChevronLeft className="size-4" /></button>
          <button title="Filter by this year" className="font-semibold hover:text-indigo-600" onClick={() => selectPeriod('Year', year)}>{year}</button>
          <button aria-label="Next year" className="p-2 hover:text-indigo-600" disabled={year >= 9999}
            onClick={() => selectPeriod('Year', year + 1)}><ChevronRight className="size-4" /></button>
        </div>
        {(['dateFrom', 'dateTo'] as const).map(key => (
          <label key={key} className={labelStyle + ' grow basis-32 sm:max-w-48'}>{key === 'dateFrom' ? 'From' : 'To'}
            <input type="date" className={control} value={filters[key] ?? ''} aria-invalid={invalid}
              onChange={e => { selectPeriod('Custom'); change({ [key]: e.target.value }); }} />
          </label>
        ))}
      </div>
      {invalid && <p role="alert" className="text-sm text-red-700">Choose an end date on or after the start date.</p>}
    </section>
  );
}

export function RequestError({ name, retry }: { name: string; retry: () => void }) {
  return (
    <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-800">
      Could not load {name}. <button className="font-semibold underline" onClick={retry}>Retry</button>
    </div>
  );
}

export function ResultBar({ count, total, exportRows }: {
  count: number;
  total?: number;
  exportRows: (signal: AbortSignal) => Promise<void> | void;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  async function download() {
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setFailed(false);
    try {
      await exportRows(controller.signal);
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div aria-live="polite" className="flex flex-wrap items-baseline gap-x-4 text-sm text-slate-600">
        <span>{count.toLocaleString()} {count === 1 ? 'record' : 'records'}</span>
        {total !== undefined && <span>Total <strong className="text-lg text-slate-900">{total.toLocaleString()} MMK</strong></span>}
      </div>
      <button onClick={download} disabled={!count || busy} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-50">
        <Download className="size-4" />{busy ? 'Exporting…' : 'Export CSV'}
      </button>
      {failed && <p role="alert" className="w-full text-sm text-red-700">Export failed. Refresh the list and try again.</p>}
    </div>
  );
}
