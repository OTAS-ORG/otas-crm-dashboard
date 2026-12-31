import test from 'node:test';
import assert from 'node:assert/strict';
import { analyticsRange, monthlySeries } from '../src/utils/analytics.ts';

test('presets use local calendar dates even just after midnight in Myanmar', () => {
  const today = new Date(2026, 4, 15, 0, 1);
  assert.deepEqual(analyticsRange('this_month', today), { dateFrom: '2026-05-01', dateTo: '2026-05-31' });
  assert.deepEqual(analyticsRange('this_quarter', today), { dateFrom: '2026-04-01', dateTo: '2026-06-30' });
  assert.deepEqual(analyticsRange('this_year', today), { dateFrom: '2026-01-01', dateTo: '2026-12-31' });
  assert.deepEqual(analyticsRange('last_30', today), { dateFrom: '2026-04-16', dateTo: '2026-05-15' });
  assert.deepEqual(analyticsRange('last_30', new Date(2024, 2, 1)), { dateFrom: '2024-02-01', dateTo: '2024-03-01' });
});

test('series preserve separate years and fill missing months only inside the selected period', () => {
  const items = [
    { _id: { year: 2025, month: 5 }, total: 100 },
    { _id: { year: 2026, month: 5 }, total: 200 },
  ];
  const series = monthlySeries(items, '2025-05-02', '2026-05-29');
  assert.equal(series.length, 13);
  assert.deepEqual(series[0], { name: 'May 2025', total: 100 });
  assert.deepEqual(series[8], { name: 'Jan 2026', total: 0 });
  assert.deepEqual(series[12], { name: 'May 2026', total: 200 });
  assert.deepEqual(monthlySeries(items, '2026-05-01', '2026-05-31'), [{ name: 'May', total: 200 }]);
});
