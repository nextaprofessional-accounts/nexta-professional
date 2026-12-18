import React, { useMemo, useState } from 'react';
import { Check, Download, Pencil, Trash2 } from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BankAccountId,
  BankAccountSummary,
  BankTransaction,
  BankTxType,
  CashflowBucket,
  PaymentMode,
} from '../../types';
import { NewBankTxInput } from '../../hooks/useNextaWorkspace';
import { formatCurrencyINR } from '../../utils/calculations';
import { BANK_ACCOUNT_META } from '../../utils/finance';
import { todayIsoDate } from '../../utils/seedDetection';
import { useTheme } from '../../context/ThemeContext';

const PAYMENT_MODES: PaymentMode[] = [
  'NEFT',
  'RTGS',
  'UPI',
  'Challan',
  'Cash',
];

const BANK_CATEGORIES = [
  'Client Invoice Settlement',
  'Monthly Staff Payroll',
  'Statutory Tax Challan',
  'Audit Software & Cloud',
  'Staff Reimbursement',
  'Internal Fund Transfer',
  'Office Rent & Utilities',
];

interface FinanceBankingTabProps {
  bankTransactions: BankTransaction[];
  bankSummaries: BankAccountSummary[];
  cashflowForecast: CashflowBucket[];
  onRecordBankTransaction: (input: NewBankTxInput) => Promise<void>;
  onReconcileBankTransaction: (txId: string) => Promise<void>;
  onEditBankTransaction: (tx: BankTransaction) => void;
  onDeleteBankTransaction: (tx: BankTransaction) => void;
  onExportBankLedgerCsv: () => void;
}

export function FinanceBankingTab({
  bankTransactions,
  bankSummaries,
  cashflowForecast,
  onRecordBankTransaction,
  onReconcileBankTransaction,
  onEditBankTransaction,
  onDeleteBankTransaction,
  onExportBankLedgerCsv,
}: FinanceBankingTabProps) {
  const { theme } = useTheme();
  const [accountFilter, setAccountFilter] = useState<'all' | BankAccountId>(
    'all'
  );
  const [reconcileFilter, setReconcileFilter] = useState<
    'all' | 'unreconciled' | 'reconciled'
  >('all');

  // Record Bank Entry Form State
  const [accountId, setAccountId] = useState<BankAccountId>('bank_hdfc');
  const [txType, setTxType] = useState<BankTxType>('credit');
  const [amount, setAmount] = useState('');
  const [txDate, setTxDate] = useState(() => todayIsoDate());
  const [counterparty, setCounterparty] = useState('');
  const [category, setCategory] = useState(BANK_CATEGORIES[0]);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('NEFT');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const totalCashLiquidity = bankSummaries.reduce(
    (sum, a) => sum + a.closingBalance,
    0
  );

  const filteredTxs = useMemo(() => {
    return bankTransactions
      .filter((tx) => {
        if (accountFilter !== 'all' && tx.accountId !== accountFilter) {
          return false;
        }
        if (reconcileFilter === 'unreconciled' && tx.reconciled) return false;
        if (reconcileFilter === 'reconciled' && !tx.reconciled) return false;
        return true;
      })
      .sort((a, b) => b.txDate.localeCompare(a.txDate));
  }, [bankTransactions, accountFilter, reconcileFilter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanAmt = Number(amount);
    if (Number.isNaN(cleanAmt) || cleanAmt <= 0) {
      setFormError('Enter a valid transaction amount greater than ₹0.');
      return;
    }
    if (counterparty.trim().length < 2) {
      setFormError('Enter a counterparty or payee name.');
      return;
    }

    setSubmitting(true);
    try {
      await onRecordBankTransaction({
        accountId,
        txDate,
        txType,
        amount: cleanAmt,
        counterparty: counterparty.trim(),
        category,
        paymentMode,
        referenceNumber: referenceNumber.trim(),
        notes: notes.trim(),
      });
      setAmount('');
      setCounterparty('');
      setReferenceNumber('');
      setNotes('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Treasury Account Balance Strip */}
      <section aria-label="Treasury bank accounts">
        <div className="grid grid-cols-1 md:grid-cols-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-800">
          <div className="p-5 bg-slate-50/50 dark:bg-slate-800/40">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Combined Cash &amp; Bank Liquidity
            </p>
            <p
              data-testid="bank-closing-total"
              className="mt-2 text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums"
            >
              {formatCurrencyINR(totalCashLiquidity)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Across 3 active firm treasury accounts
            </p>
          </div>

          {bankSummaries.map((acc) => (
            <div key={acc.accountId} className="p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                  {acc.accountName}
                </p>
                <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500 shrink-0">
                  {acc.accountNumberMasked}
                </span>
              </div>
              <p className="mt-2 text-xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                {formatCurrencyINR(acc.closingBalance)}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap">
                <span className="text-emerald-700 dark:text-emerald-400">
                  +{formatCurrencyINR(acc.totalCredits)}
                </span>{' '}
                ·{' '}
                <span className="text-slate-600 dark:text-slate-300">
                  −{formatCurrencyINR(acc.totalDebits)}
                </span>
              </p>
              {acc.unreconciledCount > 0 && (
                <p className="mt-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                  {acc.unreconciledCount} pending reconciliation
                </p>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Cashflow & 30-Day Liquidity Forecast Chart */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Actual Cashflow &amp; 30-Day Liquidity Forecast (INR)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Projects ending cash balances using open client AR realizations, net GST cash liability, and next payroll cycle.
            </p>
          </div>
          <button
            type="button"
            onClick={onExportBankLedgerCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            <Download className="w-3.5 h-3.5" />
            Export Bank Ledger CSV
          </button>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={cashflowForecast}
              margin={{ top: 8, right: 16, left: 4, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke={theme.chart.grid}
                vertical={false}
              />
              <XAxis
                dataKey="period"
                tick={{ fontSize: 11, fill: theme.chart.axis }}
              />
              <YAxis
                tick={{ fontSize: 11, fill: theme.chart.axis }}
                tickFormatter={(v) => `₹${Math.round(Number(v) / 1000)}k`}
              />
              <Tooltip
                formatter={(value) => formatCurrencyINR(Number(value))}
                contentStyle={{
                  borderRadius: '10px',
                  border: `1px solid ${theme.chart.tooltipBorder}`,
                  backgroundColor: theme.chart.tooltipBg,
                  color: theme.chart.tooltipText,
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar
                dataKey="inflows"
                name="Cash Inflows"
                fill={theme.chart.positive}
                radius={[4, 4, 0, 0]}
                isAnimationActive={false}
              />
              <Bar
                dataKey="outflows"
                name="Cash Outflows"
                fill={theme.chart.warning}
                radius={[4, 4, 0, 0]}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="endingBalance"
                name="Ending Cash Balance"
                stroke={theme.chart.primary}
                strokeWidth={2.2}
                dot={{ r: 3.5, fill: theme.chart.primary }}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Bank Statement Ledger + Record Entry Form */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <section className="xl:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Bank Statement &amp; Reconciliation Ledger ({filteredTxs.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Verify client UTR credits, payroll debits, and statutory tax challans against bank statements.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor="bank-account-filter" className="sr-only">
                Filter by bank account
              </label>
              <select
                id="bank-account-filter"
                value={accountFilter}
                onChange={(e) =>
                  setAccountFilter(e.target.value as 'all' | BankAccountId)
                }
                className="px-2.5 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md text-slate-700 dark:text-slate-300"
              >
                <option value="all">All Accounts</option>
                {(Object.keys(BANK_ACCOUNT_META) as BankAccountId[]).map(
                  (id) => (
                    <option key={id} value={id}>
                      {BANK_ACCOUNT_META[id].name}
                    </option>
                  )
                )}
              </select>

              <div className="inline-flex items-center gap-1">
                {(['all', 'unreconciled', 'reconciled'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setReconcileFilter(st)}
                    className={`px-2.5 py-1 text-xs font-medium capitalize rounded-md transition-colors ${
                      reconcileFilter === st
                        ? 'bg-slate-900 dark:bg-blue-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filteredTxs.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                No bank entries match this filter.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/65 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pl-5 pr-3">Date &amp; Ref</th>
                    <th className="py-2.5 px-3">Account &amp; Counterparty</th>
                    <th className="py-2.5 px-3">Mode</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                    <th className="py-2.5 pl-3 pr-5 text-right">Recon</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {filteredTxs.map((tx) => (
                    <tr key={tx.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/60">
                      <td className="py-3 pl-5 pr-3 whitespace-nowrap font-mono tabular-nums">
                        <p className="text-slate-900 dark:text-slate-100 font-medium">
                          {tx.txDate}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {tx.referenceNumber}
                        </p>
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {tx.counterparty}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {tx.accountName} · {tx.category}
                        </p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap font-mono text-slate-600 dark:text-slate-300">
                        {tx.paymentMode}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                          tx.txType === 'credit'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {tx.txType === 'credit' ? '+' : '−'}
                        {formatCurrencyINR(tx.amount)}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {tx.reconciled ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 mr-1">
                              <Check className="w-3.5 h-3.5" />
                              Matched
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onReconcileBankTransaction(tx.id)}
                              className="px-2.5 py-1 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                            >
                              Reconcile
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEditBankTransaction(tx)}
                            aria-label={`Edit bank entry ${tx.referenceNumber}`}
                            data-testid={`edit-bank-${tx.id}`}
                            title="Edit bank transaction"
                            className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:border-blue-300 dark:hover:border-blue-400/50 transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteBankTransaction(tx)}
                            aria-label={`Delete bank entry ${tx.referenceNumber}`}
                            data-testid={`delete-bank-${tx.id}`}
                            title="Delete bank transaction"
                            className="p-1.5 text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:border-red-300 dark:hover:border-red-700/80 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right Column: Record Bank Transaction Form */}
        <aside className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Record Bank Entry
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
            Log NEFT/RTGS receipts, tax challans, vendor debits, or petty cash vouchers.
          </p>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label
                htmlFor="bank-account-select"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Bank / Cash Account
              </label>
              <select
                id="bank-account-select"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value as BankAccountId)}
                className="w-full px-2.5 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
              >
                {(Object.keys(BANK_ACCOUNT_META) as BankAccountId[]).map(
                  (id) => (
                    <option key={id} value={id}>
                      {BANK_ACCOUNT_META[id].name}
                    </option>
                  )
                )}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="bank-type-select"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Entry Type
                </label>
                <select
                  id="bank-type-select"
                  value={txType}
                  onChange={(e) => setTxType(e.target.value as BankTxType)}
                  className="w-full px-2.5 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                >
                  <option value="credit">Credit (Inflow)</option>
                  <option value="debit">Debit (Outflow)</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="bank-amount-input"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Amount (₹)
                </label>
                <input
                  id="bank-amount-input"
                  type="number"
                  min="1"
                  step="1"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="45000"
                  className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="bank-counterparty-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Counterparty / Payee
              </label>
              <input
                id="bank-counterparty-input"
                type="text"
                value={counterparty}
                onChange={(e) => setCounterparty(e.target.value)}
                placeholder="e.g., Apex Manufacturing Ltd"
                className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="bank-category-select"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Category
                </label>
                <select
                  id="bank-category-select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                >
                  {BANK_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="bank-mode-select"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Payment Mode
                </label>
                <select
                  id="bank-mode-select"
                  value={paymentMode}
                  onChange={(e) =>
                    setPaymentMode(e.target.value as PaymentMode)
                  }
                  className="w-full px-2.5 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                >
                  {PAYMENT_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="bank-date-input"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Value Date
                </label>
                <input
                  id="bank-date-input"
                  type="date"
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
              <div>
                <label
                  htmlFor="bank-ref-input"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  UTR / Reference #
                </label>
                <input
                  id="bank-ref-input"
                  type="text"
                  value={referenceNumber}
                  onChange={(e) => setReferenceNumber(e.target.value)}
                  placeholder="UTR261208..."
                  className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="bank-notes-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Remarks
              </label>
              <input
                id="bank-notes-input"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional reconciliation notes"
                className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-lg"
              />
            </div>

            {formError && (
              <p className="text-xs text-red-700 dark:text-red-400 font-medium">{formError}</p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 rounded-lg hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-60 transition-colors"
            >
              {submitting ? 'Saving Entry...' : 'Record Bank Transaction'}
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}
