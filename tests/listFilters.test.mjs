import test from 'node:test';
import assert from 'node:assert/strict';
import { csvContent, dateRange, toMMK } from '../src/utils/listFilters.ts';

test('quick filters use local calendar days and Monday through Sunday', () => {
  const sunday = new Date(2023, 0, 1, 0, 1);
  assert.deepEqual(dateRange('Today', sunday), { dateFrom: '2023-01-01', dateTo: '2023-01-01' });
  assert.deepEqual(dateRange('This week', sunday), { dateFrom: '2022-12-26', dateTo: '2023-01-01' });
  assert.deepEqual(dateRange('Last month', sunday), { dateFrom: '2022-12-01', dateTo: '2022-12-31' });
  assert.deepEqual(dateRange('This month', new Date(2024, 1, 1)), { dateFrom: '2024-02-01', dateTo: '2024-02-29' });
  assert.deepEqual(dateRange('This year', sunday), { dateFrom: '2023-01-01', dateTo: '2023-12-31' });
  assert.deepEqual(dateRange('Year', sunday, 2021), { dateFrom: '2021-01-01', dateTo: '2021-12-31' });
  assert.deepEqual(dateRange('All dates'), { dateFrom: '', dateTo: '' });
});

test('CSV retains Myanmar text, quotes and newlines and neutralizes formula cells', () => {
  const text = csvContent([['မြန်မာ', 'a,"b"\nc'], [' =1+1', -3]]);
  assert.equal(text, '\uFEFF"မြန်မာ","a,""b""\nc"\r\n"\' =1+1","-3"');
});

test('USD conversion rounds individual rows before summing', () => {
  assert.equal(toMMK(1.25, 'USD', 3102), 3878);
  assert.equal(toMMK(1000, 'MMK', 3102), 1000);
});
