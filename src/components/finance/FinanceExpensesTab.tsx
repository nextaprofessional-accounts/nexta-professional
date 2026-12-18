import React, { useEffect, useMemo, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import {
  ClientSite,
  ExpenseCategory,
  ExpenseStatus,
  FinanceExpense,
  StaffMember,
} from '../../types';
import { NewExpenseInput } from '../../hooks/useNextaWorkspace';
import { formatCurrencyINR } from '../../utils/calculations';
import { todayIsoDate } from '../../utils/seedDetection';

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Site Travel',
  'Audit Software',
  'Statutory & Filing',
  'Client Reimbursement',
  'Office Ops',
];

interface FinanceExpensesTabProps {
  expenses: FinanceExpense[];
  staff: StaffMember[];
  clients: ClientSite[];
  onAddExpense: (input: NewExpenseInput) => Promise<void>;
  onUpdateExpenseStatus: (
    expenseId: string,
    status: ExpenseStatus
  ) => Promise<void>;
  onEditExpense: (expense: FinanceExpense) => void;
  onDeleteExpense: (expense: FinanceExpense) => void;
}

export function FinanceExpensesTab({
  expenses,
  staff,
  clients,
  onAddExpense,
  onUpdateExpenseStatus,
  onEditExpense,
  onDeleteExpense,
}: FinanceExpensesTabProps) {
  const [expenseStatusFilter, setExpenseStatusFilter] = useState<
    'all' | ExpenseStatus
  >('all');

  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] =
    useState<ExpenseCategory>('Site Travel');
  const [expStaffId, setExpStaffId] = useState(staff[0]?.id || '');
  const [expClientId, setExpClientId] = useState(clients[0]?.id || '');
  const [expDate, setExpDate] = useState(() => todayIsoDate());
  const [expAmount, setExpAmount] = useState('');
  const [expHasGst, setExpHasGst] = useState(true);
  const [expReimbursable, setExpReimbursable] = useState(true);
  const [expNotes, setExpNotes] = useState('');
  const [expError, setExpError] = useState('');
  const [expSubmitting, setExpSubmitting] = useState(false);

  useEffect(() => {
    if (staff.length > 0 && (!expStaffId || !staff.some((s) => s.id === expStaffId))) {
      setExpStaffId(staff[0].id);
    }
  }, [staff, expStaffId]);

  useEffect(() => {
    if (clients.length > 0 && (!expClientId || !clients.some((c) => c.id === expClientId))) {
      setExpClientId(clients[0].id);
    }
  }, [clients, expClientId]);

  const filteredExpenses = useMemo(() => {
    return expenses.filter((e) => {
      if (expenseStatusFilter !== 'all' && e.status !== expenseStatusFilter) {
        return false;
      }
      return true;
    });
  }, [expenses, expenseStatusFilter]);

  const expenseStatusText = (status: ExpenseStatus) => {
    if (status === 'reimbursed')
      return { label: 'Reimbursed', cls: 'text-emerald-700 dark:text-emerald-400' };
    if (status === 'approved')
      return { label: 'Approved', cls: 'text-blue-700 dark:text-blue-300' };
    if (status === 'rejected')
      return { label: 'Rejected', cls: 'text-red-700 dark:text-red-400' };
    return { label: 'Pending', cls: 'text-amber-700 dark:text-amber-400' };
  };

  const handleExpenseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setExpError('');

    if (expTitle.trim().length < 2) {
      setExpError('Enter an expense description (at least 2 characters).');
      return;
    }
    const cleanAmt = Number(expAmount);
    if (Number.isNaN(cleanAmt) || cleanAmt <= 0) {
      setExpError('Enter a valid expense amount greater than ₹0.');
      return;
    }
    const activeStaffId = expStaffId || staff[0]?.id || '';
    const activeClientId = expClientId || clients[0]?.id || '';
    if (!activeStaffId || !activeClientId) {
      setExpError('Select both a staff member and a client site.');
      return;
    }

    const computedItc = expHasGst ? Math.round(cleanAmt * 0.18) : 0;

    setExpSubmitting(true);
    try {
      await onAddExpense({
        title: expTitle.trim(),
        category: expCategory,
        staffId: activeStaffId,
        clientId: activeClientId,
        expenseDate: expDate,
        amount: cleanAmt,
        gstItcAmount: computedItc,
        reimbursable: expReimbursable,
        notes: expNotes.trim(),
      });
      setExpTitle('');
      setExpAmount('');
      setExpNotes('');
    } finally {
      setExpSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
      {/* Left 2 Cols: Expense Ledger */}
      <section className="xl:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Firm Expenses &amp; Staff Reimbursements
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Approve field travel, statutory filing fees, and audit tools with GST ITC tracking.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              ['all', 'pending', 'approved', 'reimbursed', 'rejected'] as Array<
                'all' | ExpenseStatus
              >
            ).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setExpenseStatusFilter(st)}
                className={`px-3 py-1 text-xs font-medium capitalize rounded-md transition-colors whitespace-nowrap ${
                  expenseStatusFilter === st
                    ? 'bg-slate-900 dark:bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {filteredExpenses.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              No expenses in this status bucket.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredExpenses.map((exp) => {
              const st = expenseStatusText(exp.status);
              return (
                <div
                  key={exp.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/60"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {exp.title}
                      </p>
                      <span className={`text-xs font-semibold ${st.cls}`}>
                        · {st.label}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                      <span className="text-slate-700 dark:text-slate-300 font-medium">
                        {exp.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{exp.staffName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{exp.clientName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {exp.expenseDate}
                      </span>
                      {exp.reimbursable && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-600 dark:text-slate-300">
                            Staff Reimbursable
                          </span>
                        </>
                      )}
                    </div>
                    {exp.notes && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">{exp.notes}</p>
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                    <div className="text-right font-mono tabular-nums">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {formatCurrencyINR(exp.amount)}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        ITC {formatCurrencyINR(exp.gstItcAmount)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {exp.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateExpenseStatus(exp.id, 'approved')
                            }
                            className="px-2.5 py-1.5 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 rounded-md hover:bg-slate-800 dark:hover:bg-blue-700"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateExpenseStatus(exp.id, 'rejected')
                            }
                            className="px-2.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md hover:bg-red-50 dark:hover:bg-red-950/50"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {exp.status === 'approved' && exp.reimbursable && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateExpenseStatus(exp.id, 'reimbursed')
                          }
                          className="px-2.5 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 rounded-lg hover:bg-emerald-100 whitespace-nowrap"
                        >
                          Mark Reimbursed
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onEditExpense(exp)}
                        aria-label={`Edit expense ${exp.title}`}
                        data-testid={`edit-expense-${exp.id}`}
                        title="Edit expense entry"
                        className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:border-blue-300 dark:hover:border-blue-400/50 transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteExpense(exp)}
                        aria-label={`Delete expense ${exp.title}`}
                        data-testid={`delete-expense-${exp.id}`}
                        title="Delete expense entry"
                        className="p-1.5 text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:border-red-300 dark:hover:border-red-700/80 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Right Col: Log New Expense Form */}
      <aside className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Log Expense or Staff Claim
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
          Record site travel, audit tools, or client-billable disbursements.
        </p>

        <form onSubmit={handleExpenseSubmit} className="space-y-3.5">
          <div>
            <label
              htmlFor="exp-title-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Expense Description
            </label>
            <input
              id="exp-title-input"
              type="text"
              value={expTitle}
              onChange={(e) => setExpTitle(e.target.value)}
              placeholder="e.g., Inter-Site Cab to Orion Logistics"
              className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="exp-category-select"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Category
              </label>
              <select
                id="exp-category-select"
                value={expCategory}
                onChange={(e) =>
                  setExpCategory(e.target.value as ExpenseCategory)
                }
                className="w-full px-2.5 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="exp-amount-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Amount (₹)
              </label>
              <input
                id="exp-amount-input"
                type="number"
                min="1"
                step="1"
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder="4500"
                className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 dark:border-slate-800 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="exp-staff-select"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Staff Member
              </label>
              <select
                id="exp-staff-select"
                value={expStaffId}
                onChange={(e) => setExpStaffId(e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
              >
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="exp-client-select"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Client Site
              </label>
              <select
                id="exp-client-select"
                value={expClientId}
                onChange={(e) => setExpClientId(e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.siteCode} · {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="exp-date-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Expense Date
            </label>
            <input
              id="exp-date-input"
              type="date"
              value={expDate}
              onChange={(e) => setExpDate(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-slate-200 dark:border-slate-800 rounded-lg"
            />
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={expHasGst}
                onChange={(e) => setExpHasGst(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-700"
              />
              Eligible for 18% GST Input Tax Credit (ITC)
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={expReimbursable}
                onChange={(e) => setExpReimbursable(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-700"
              />
              Staff out-of-pocket reimbursement claim
            </label>
          </div>

          <div>
            <label
              htmlFor="exp-notes-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Notes / Receipt Reference
            </label>
            <input
              id="exp-notes-input"
              type="text"
              value={expNotes}
              onChange={(e) => setExpNotes(e.target.value)}
              placeholder="GST invoice #, cab voucher, or MCA challan"
              className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-lg"
            />
          </div>

          {expError && (
            <p className="text-xs text-red-700 dark:text-red-400 font-medium">{expError}</p>
          )}

          <button
            type="submit"
            disabled={expSubmitting}
            className="w-full py-2.5 px-4 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 rounded-lg hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-60 transition-colors"
          >
            {expSubmitting ? 'Logging Claim...' : 'Submit Expense Claim'}
          </button>
        </form>
      </aside>
    </div>
  );
}
