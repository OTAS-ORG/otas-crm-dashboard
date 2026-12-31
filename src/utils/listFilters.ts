export interface ListFilters {
  search?: string;
  status?: string;
  type?: string;
  category?: string;
  department?: string;
  userId?: string;
  paymentStatus?: string;
  paymentMethod?: string;
  currency?: string;
  dateFrom?: string;
  dateTo?: string;
}

export const periods = ['All dates', 'Today', 'This week', 'This month', 'Last month', 'This year', 'Year', 'Custom'] as const;
export type Period = typeof periods[number];

export function localDay(d: Date) {
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}

export function dateRange(period: Period, today = new Date(), year = today.getFullYear()) {
  const y = today.getFullYear();
  const m = today.getMonth();
  const day = today.getDate();
  const range = (start: Date, end: Date) => ({ dateFrom: localDay(start), dateTo: localDay(end) });
  switch (period) {
    case 'Today': return range(today, today);
    case 'This week': {
      const monday = day - (today.getDay() + 6) % 7;
      return range(new Date(y, m, monday), new Date(y, m, monday + 6));
    }
    case 'This month': return range(new Date(y, m, 1), new Date(y, m + 1, 0));
    case 'Last month': return range(new Date(y, m - 1, 1), new Date(y, m, 0));
    case 'This year': return range(new Date(y, 0, 1), new Date(y, 11, 31));
    case 'Year': return range(new Date(year, 0, 1), new Date(year, 11, 31));
    default: return { dateFrom: '', dateTo: '' };
  }
}

export function toMMK(amount: number, currency?: string, rate?: number) {
  return currency === 'USD' ? Math.round(amount * (rate || 0)) : amount;
}

type Row = (string | number | undefined)[];
export function csvContent(rows: Row[]) {
  return '\uFEFF' + rows.map(row => row.map(cell => {
    const text = String(cell ?? '');
    const safe = typeof cell === 'string' && /^\s*[=+@-]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n');
}

export function downloadCSV(name: string, rows: Row[]) {
  const url = URL.createObjectURL(new Blob([csvContent(rows)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
