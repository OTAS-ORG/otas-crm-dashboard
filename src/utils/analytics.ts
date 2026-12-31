import { dateRange, localDay } from './listFilters.ts';

export type Preset = 'this_month' | 'last_30' | 'this_quarter' | 'this_year';

export function analyticsRange(preset: Preset, today = new Date()) {
  const y = today.getFullYear();
  const m = today.getMonth();
  if (preset === 'last_30') {
    return { dateFrom: localDay(new Date(y, m, today.getDate() - 29)), dateTo: localDay(today) };
  }
  if (preset === 'this_quarter') {
    const first = m - m % 3;
    return { dateFrom: localDay(new Date(y, first, 1)), dateTo: localDay(new Date(y, first + 3, 0)) };
  }
  return dateRange(preset === 'this_month' ? 'This month' : 'This year', today);
}

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function monthlySeries(
  items: { _id: { year: number; month: number }; total: number }[], from: string, to: string,
) {
  const [firstYear, firstMonth] = from.split('-').map(Number);
  const [lastYear, lastMonth] = to.split('-').map(Number);
  const totals = new Map(items.map(({ _id, total }) => [_id.year * 12 + _id.month - 1, total]));
  const result = [];
  for (let i = firstYear * 12 + firstMonth - 1; i < lastYear * 12 + lastMonth; i++) {
    const label = months[i % 12];
    const name = firstYear === lastYear ? label : label + ' ' + Math.floor(i / 12);
    result.push({ name, total: totals.get(i) ?? 0 });
  }
  return result;
}
