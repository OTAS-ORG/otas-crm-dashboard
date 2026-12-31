import { useEffect, useState } from 'react';
import { dateRange, type ListFilters, type Period } from '../utils/listFilters';

export function useListFilters() {
  const [filters, setFilters] = useState<ListFilters>({});
  const [period, setPeriod] = useState<Period>('All dates');
  const [page, setPage] = useState(1);
  const invalid = Boolean(filters.dateFrom && filters.dateTo && filters.dateFrom > filters.dateTo);

  function change(values: ListFilters) {
    setPage(1);
    setFilters(previous => ({ ...previous, ...values }));
  }

  function selectPeriod(next: Period, year?: number) {
    setPeriod(next);
    if (next !== 'Custom') change(dateRange(next, new Date(), year));
  }

  function reset() {
    setFilters({});
    setPeriod('All dates');
    setPage(1);
  }

  return { filters, change, reset, period, selectPeriod, page, setPage, invalid };
}

// Associate every response (including errors) with the exact request that started it.
// Even before effect cleanup, never display a previous selection's rows or totals.
export function useListRequest<T>(load: (signal: AbortSignal) => Promise<T>, invalid = false, delay = 0) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ load: typeof load; revision: number; data?: T; failed?: boolean }>();
  useEffect(() => {
    if (invalid) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await load(controller.signal);
        if (!controller.signal.aborted) setResult({ load, revision, data });
      } catch {
        if (!controller.signal.aborted) setResult({ load, revision, failed: true });
      }
    }, delay);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [load, invalid, revision, delay]);

  const current = !invalid && result?.load === load && result.revision === revision ? result : undefined;
  return { data: current?.data, failed: current?.failed, retry: () => setRevision(n => n + 1) };
}
