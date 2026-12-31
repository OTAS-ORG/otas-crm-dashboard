import React, { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { expenseService, userManagementService } from '../services/api';
import type { Expense, ExpenseSummary } from '../types';
import { Plus, Receipt, Trash2 } from 'lucide-react';
import { FilterBar, RequestError, ResultBar } from '../components/ListFilters';
import { useListFilters, useListRequest } from '../hooks/useListFilters';
import { downloadCSV, toMMK, type ListFilters } from '../utils/listFilters';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

async function exportExpenses(filters: ListFilters, count: number, signal: AbortSignal) {
  const rows: Expense[] = [];
  for (let page = 1; rows.length < count; page++) {
    const data = await expenseService.getExpenses({ ...filters, page, limit: 200 }, signal);
    if (data.total !== count || !data.expenses.length) throw new Error('Expense list changed');
    rows.push(...data.expenses);
  }
  if (rows.length !== count || new Set(rows.map(row => row._id)).size !== count) {
    throw new Error('Expense list changed');
  }
  signal.throwIfAborted();
  downloadCSV('expenses', [
    ['Date', 'Description', 'Category', 'Department', 'User', 'Status', 'Payment method', 'Currency', 'Amount', 'Exchange rate', 'Total MMK'],
    ...rows.map(e => [e.date.slice(0, 10), e.description, e.category, e.department, e.createdBy?.username || 'System',
      e.status || 'Pending', e.paymentMethod, e.currency, e.amount, e.exchangeRate, toMMK(e.amount, e.currency, e.exchangeRate)]),
  ]);
}

function Breakdown({ summary }: { summary: ExpenseSummary }) {
  const months = summary.monthlyData.map(({ _id, total }) => ({
    name: MONTHS[_id.month - 1] + ' ' + _id.year,
    total,
  }));
  const max = Math.max(1, ...months.map(m => m.total));
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="mb-3 text-sm font-semibold text-slate-800">Top Categories</h3>
        {summary.categoryBreakdown.slice(0, 3).map(c => (
          <div key={c._id} className="flex justify-between gap-2 py-1 text-sm text-slate-600">
            <span className="truncate">{c._id}</span>
            <span className="shrink-0 font-medium">{c.total.toLocaleString()} MMK</span>
          </div>
        ))}
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:col-span-2">
        <h3 className="mb-3 text-sm font-semibold text-slate-800">Monthly Expenses</h3>
        <div className="flex gap-3 overflow-x-auto">
          {months.map(m => (
            <div key={m.name} className="flex min-w-max flex-1 flex-col items-center gap-1 text-xs text-slate-600">
              <div className="flex h-16 w-full max-w-16 items-end">
                <div className="w-full rounded-t bg-primary/80 min-h-[2px]"
                  style={{ height: (m.total / max) * 100 + '%' }} title={m.total.toLocaleString() + ' MMK'} />
              </div>
              <span>{m.name}</span>
              <span className="text-[11px] font-medium">{m.total.toLocaleString()} MMK</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const Expenses: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const canViewAll = user?.role === 'Admin' || user?.departments?.includes('Finance');
  const state = useListFilters();
  const { filters, invalid, page: currentPage, setPage: setCurrentPage } = state;
  const [showDeleteModal, setShowDeleteModal] = useState<Expense | null>(null);
  const delay = filters.search ? 250 : 0;
  const loadRows = useCallback((signal: AbortSignal) =>
    expenseService.getExpenses({ ...filters, page: currentPage, limit: 20 }, signal), [filters, currentPage]);
  const loadSummary = useCallback((signal: AbortSignal) =>
    expenseService.getSummary(filters, signal), [filters]);
  const list = useListRequest(loadRows, invalid, delay);
  const report = useListRequest(loadSummary, invalid, delay);
  const categories = useListRequest(expenseService.getCategories);
  const departments = useListRequest(expenseService.getDepartments);
  const users = useListRequest(userManagementService.getUsers, !canViewAll);
  const { data } = list;
  const expenses = data?.expenses ?? [];
  const totalPages = data?.pages ?? 0;

  const handleDelete = async () => {
    if (!showDeleteModal) return;
    try {
      await expenseService.deleteExpense(showDeleteModal._id);
      setShowDeleteModal(null);
      if (currentPage > 1 && expenses.length === 1) setCurrentPage(currentPage - 1);
      list.retry();
      report.retry();
    } catch (error) {
      console.error('Error deleting expense:', error);
    }
  };

  return (
    <div className="max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center mb-6">
        <div className="relative z-10 mb-4 sm:mb-0">
          <h2 className="text-2xl font-bold text-slate-800 tracking-tight">Expenses</h2>
          <p className="text-sm text-slate-500 mt-1">
            {canViewAll ? 'Track and manage business expenses' : 'Track and manage your submitted expenses'}
          </p>
        </div>
        <button
          onClick={() => navigate('/expenses/new')}
          className="relative z-10 flex items-center gap-2 bg-primary hover:bg-primary/90 text-white px-5 py-2.5 rounded-xl font-medium transition-all shadow-lg shadow-primary/25"
        >
          <Plus className="w-4 h-4" />
          New Expense
        </button>
      </div>

      <FilterBar state={state} placeholder="Search expenses, notes or categories" fields={[
        { key: 'category', label: 'Category', options: categories.data?.map(c => c.name) ?? [] },
        { key: 'department', label: 'Department', options: departments.data?.map(d => d.name) ?? [] },
        ...(canViewAll ? [{
          key: 'userId' as const, label: 'User',
          options: users.data?.map(u => ({ value: u._id, label: u.username })) ?? [],
        }] : []),
        { key: 'status', label: 'Status', options: ['Pending', 'Approved', 'Rejected'] },
        { key: 'paymentMethod', label: 'Payment method', options: [
          'Cash', 'KBZPay', 'WavePay', 'AYAPay', 'KBZ Bank Transfer', 'AYA Bank Transfer', 'Other',
        ] },
      ]} />
      {categories.failed && <RequestError name="categories" retry={categories.retry} />}
      {departments.failed && <RequestError name="departments" retry={departments.retry} />}
      {users.failed && <RequestError name="users" retry={users.retry} />}
      {data && <>
        <ResultBar count={data.total} total={report.data?.totalExpensesMMK}
          exportRows={signal => exportExpenses(filters, data.total, signal)} />
        {report.failed ? <RequestError name="expense totals" retry={report.retry} />
          : !report.data ? <p className="mb-4 text-sm text-slate-500">Loading totals…</p>
          : data.total > 0 && <Breakdown summary={report.data} />}
      </>}

      {/* Expense Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200/60 overflow-hidden">
        {invalid ? null : list.failed ? <RequestError name="expenses" retry={list.retry} /> : !data ? (
          <div className="p-12 text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
            <p className="text-slate-500 mt-3 text-sm">Loading expenses...</p>
          </div>
        ) : expenses.length === 0 ? (
          <div className="p-12 text-center">
            <Receipt className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-slate-500 font-medium">No expenses found</p>
            <p className="text-sm text-slate-400 mt-1">Try another search or reset the filters.</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/50">
                    <th className="text-left px-5 py-3 font-medium text-slate-500">Date</th>
                    <th className="text-left px-5 py-3 font-medium text-slate-500">Description</th>
                    <th className="text-left px-5 py-3 font-medium text-slate-500">Category</th>
                    <th className="text-left px-5 py-3 font-medium text-slate-500">Department</th>
                    <th className="text-left px-5 py-3 font-medium text-slate-500">User</th>
                    <th className="text-right px-5 py-3 font-medium text-slate-500">Amount</th>
                    <th className="text-left px-5 py-3 font-medium text-slate-500">Status</th>
                    <th className="text-left px-5 py-3 font-medium text-slate-500">Payment</th>
                    <th className="text-center px-5 py-3 font-medium text-slate-500">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {expenses.map((expense) => (
                    <tr
                      key={expense._id}
                      className="border-b border-slate-50 hover:bg-slate-50/50 cursor-pointer transition-colors"
                      onClick={() => navigate(`/expenses/${expense._id}`)}
                    >
                      <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">
                        {new Date(expense.date).toLocaleDateString(undefined, { timeZone: 'UTC' })}
                      </td>
                      <td className="px-5 py-3.5 font-medium text-slate-800 max-w-[250px] truncate">
                        {expense.description}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
                          {expense.category}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">
                        {expense.department || '-'}
                      </td>
                      <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-[10px] font-bold text-slate-600 uppercase shrink-0">
                            {typeof expense.createdBy === 'object' && expense.createdBy?.username
                              ? expense.createdBy.username.charAt(0)
                              : 'S'}
                          </div>
                          <span className="font-medium text-slate-700">
                            {typeof expense.createdBy === 'object' && expense.createdBy?.username
                              ? expense.createdBy.username
                              : 'System'}
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right font-semibold text-slate-800 whitespace-nowrap">
                        {toMMK(expense.amount, expense.currency, expense.exchangeRate).toLocaleString()} MMK
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <div className="flex flex-col gap-1 items-start">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                            expense.status === 'Approved' ? 'bg-emerald-100 text-emerald-700 border-emerald-200' :
                            expense.status === 'Rejected' ? 'bg-red-100 text-red-700 border-red-200' :
                            'bg-amber-100 text-amber-700 border-amber-200'
                          }`}>
                            {expense.status || 'Pending'}
                          </span>
                          {expense.isReimbursedViaPayroll && (
                            <span className="inline-flex items-center px-2 py-0.2 rounded-full text-[10px] font-semibold bg-blue-100 text-blue-700 border border-blue-200">
                              Paid in Payroll
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-slate-500 whitespace-nowrap">
                        {expense.paymentMethod || '-'}
                      </td>
                      <td className="px-5 py-3.5 text-center">
                        <button
                          onClick={(e) => { e.stopPropagation(); setShowDeleteModal(expense); }}
                          className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {totalPages > 1 && (
              <div className="flex items-center justify-between px-5 py-3 border-t border-slate-100">
                <p className="text-sm text-slate-500">Page {currentPage} of {totalPages}</p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                    disabled={currentPage === 1}
                    className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg disabled:opacity-50 hover:bg-slate-50"
                  >
                    Previous
                  </button>
                  <button
                    onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                    disabled={currentPage === totalPages}
                    className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg disabled:opacity-50 hover:bg-slate-50"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
            <h3 className="text-lg font-bold text-slate-800 mb-2">Delete Expense</h3>
            <p className="text-slate-600 mb-6">
              Are you sure you want to delete <strong>{showDeleteModal.description}</strong>? This action cannot be undone.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setShowDeleteModal(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                className="px-4 py-2 text-sm font-medium text-white bg-red-500 hover:bg-red-600 rounded-xl transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Expenses;
