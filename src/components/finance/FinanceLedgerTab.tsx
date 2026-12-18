import React, { useEffect, useMemo, useState } from 'react';
import { Download, Pencil, Trash2 } from 'lucide-react';
import {
  ClientSite,
  JournalEntry,
  TrialBalanceReport,
} from '../../types';
import { NewJournalEntryInput } from '../../hooks/useNextaWorkspace';
import { formatCurrencyINR } from '../../utils/calculations';
import { CHART_OF_ACCOUNTS } from '../../utils/finance';
import { todayIsoDate } from '../../utils/seedDetection';

interface FinanceLedgerTabProps {
  clients: ClientSite[];
  allEntries: JournalEntry[];
  trialBalance: TrialBalanceReport;
  onPostJournalEntry: (input: NewJournalEntryInput) => Promise<void>;
  onReverseJournalEntry: (entryId: string) => Promise<void>;
  onEditJournalEntry: (entry: JournalEntry) => void;
  onDeleteJournalEntry: (entry: JournalEntry) => void;
  onExportTrialBalanceCsv: () => void;
}

export function FinanceLedgerTab({
  clients,
  allEntries,
  trialBalance,
  onPostJournalEntry,
  onReverseJournalEntry,
  onEditJournalEntry,
  onDeleteJournalEntry,
  onExportTrialBalanceCsv,
}: FinanceLedgerTabProps) {
  const [sourceFilter, setSourceFilter] = useState<'all' | 'manual' | 'system'>(
    'all'
  );
  const [accountFilter, setAccountFilter] = useState<string>('all');

  // Post Manual Journal Voucher Form State
  const [debitCode, setDebitCode] = useState('5400');
  const [creditCode, setCreditCode] = useState('1010');
  const [amount, setAmount] = useState('');
  const [entryDate, setEntryDate] = useState(() => todayIsoDate());
  const [clientId, setClientId] = useState(clients[0]?.id || '');
  const [narration, setNarration] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (clients.length > 0 && (!clientId || !clients.some((c) => c.id === clientId))) {
      setClientId(clients[0].id);
    }
  }, [clients, clientId]);

  const filteredEntries = useMemo(() => {
    return allEntries.filter((entry) => {
      if (sourceFilter === 'manual' && entry.isSystemGenerated) return false;
      if (sourceFilter === 'system' && !entry.isSystemGenerated) return false;
      if (
        accountFilter !== 'all' &&
        entry.debitAccountCode !== accountFilter &&
        entry.creditAccountCode !== accountFilter
      ) {
        return false;
      }
      return true;
    });
  }, [allEntries, sourceFilter, accountFilter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (debitCode === creditCode) {
      setFormError('Debit and Credit accounts must be different.');
      return;
    }
    const cleanAmt = Number(amount);
    if (Number.isNaN(cleanAmt) || cleanAmt <= 0) {
      setFormError('Enter a valid journal amount greater than ₹0.');
      return;
    }
    if (narration.trim().length < 4) {
      setFormError('Enter a clear voucher narration (at least 4 characters).');
      return;
    }
    const activeClientId = clientId || clients[0]?.id || '';
    if (!activeClientId) {
      setFormError('Select a client or firm cost center.');
      return;
    }

    setSubmitting(true);
    try {
      await onPostJournalEntry({
        entryDate,
        narration: narration.trim(),
        debitAccountCode: debitCode,
        creditAccountCode: creditCode,
        amount: cleanAmt,
        clientId: activeClientId,
      });
      setAmount('');
      setNarration('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live Trial Balance Statement */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Trial Balance &amp; Chart of Accounts
              </h2>
              <span
                data-testid="trial-balance-status"
                className={`text-xs font-semibold ${
                  trialBalance.isBalanced
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-700 dark:text-red-400'
                }`}
              >
                ·{' '}
                {trialBalance.isBalanced
                  ? 'Tallied (Dr = Cr)'
                  : 'Out of Balance'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Real-time double-entry balances merging automated invoice, payroll, GST/TDS, and manual journal vouchers.
            </p>
          </div>
          <button
            type="button"
            onClick={onExportTrialBalanceCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors whitespace-nowrap self-start sm:self-auto"
          >
            <Download className="w-3.5 h-3.5" />
            Export Trial Balance CSV
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/65 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pl-5 pr-3">Code &amp; Account Name</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3 text-right">Opening Dr / Cr</th>
                <th className="py-2.5 px-3 text-right">Period Debit</th>
                <th className="py-2.5 px-3 text-right">Period Credit</th>
                <th className="py-2.5 px-3 text-right">Closing Debit</th>
                <th className="py-2.5 pl-3 pr-5 text-right">Closing Credit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs sm:text-sm">
              {trialBalance.rows.map((row) => (
                <tr key={row.accountCode} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/60">
                  <td className="py-2.5 pl-5 pr-3 whitespace-nowrap">
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400 mr-2">
                      {row.accountCode}
                    </span>
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {row.accountName}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {row.accountType}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {row.openingDebit > 0
                      ? `${formatCurrencyINR(row.openingDebit)} Dr`
                      : row.openingCredit > 0
                        ? `${formatCurrencyINR(row.openingCredit)} Cr`
                        : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {row.periodDebit > 0
                      ? formatCurrencyINR(row.periodDebit)
                      : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {row.periodCredit > 0
                      ? formatCurrencyINR(row.periodCredit)
                      : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {row.closingDebit > 0
                      ? formatCurrencyINR(row.closingDebit)
                      : '—'}
                  </td>
                  <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {row.closingCredit > 0
                      ? formatCurrencyINR(row.closingCredit)
                      : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 font-semibold text-xs sm:text-sm text-slate-900 dark:text-slate-100">
                <td colSpan={2} className="py-3 pl-5 pr-3">
                  Trial Balance Total
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  {formatCurrencyINR(trialBalance.totalOpeningDebit)}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                  {formatCurrencyINR(trialBalance.totalPeriodDebit)}
                </td>
                <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                  {formatCurrencyINR(trialBalance.totalPeriodCredit)}
                </td>
                <td
                  data-testid="tb-closing-debit"
                  className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap"
                >
                  {formatCurrencyINR(trialBalance.totalClosingDebit)}
                </td>
                <td
                  data-testid="tb-closing-credit"
                  className="py-3 pl-3 pr-5 text-right font-mono tabular-nums whitespace-nowrap"
                >
                  {formatCurrencyINR(trialBalance.totalClosingCredit)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Bottom 2-Column Split: Journal Register + Post Manual Voucher Form */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <section className="xl:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Double-Entry Journal Register ({filteredEntries.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Audit trail of system-derived postings and manual adjustment vouchers.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1">
                {(['all', 'manual', 'system'] as const).map((src) => (
                  <button
                    key={src}
                    type="button"
                    onClick={() => setSourceFilter(src)}
                    className={`px-2.5 py-1 text-xs font-medium capitalize rounded-md transition-colors ${
                      sourceFilter === src
                        ? 'bg-slate-900 dark:bg-blue-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {src}
                  </button>
                ))}
              </div>
              <label htmlFor="ledger-account-filter" className="sr-only">
                Filter by account
              </label>
              <select
                id="ledger-account-filter"
                value={accountFilter}
                onChange={(e) => setAccountFilter(e.target.value)}
                className="px-2.5 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md text-slate-700 dark:text-slate-300"
              >
                <option value="all">All Accounts</option>
                {CHART_OF_ACCOUNTS.map((acc) => (
                  <option key={acc.code} value={acc.code}>
                    {acc.code} · {acc.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredEntries.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                No journal entries match the selected filter.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/65 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pl-5 pr-3">Voucher &amp; Date</th>
                    <th className="py-2.5 px-3">Debit / Credit Accounts</th>
                    <th className="py-2.5 px-3">Narration &amp; Cost Center</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                    <th className="py-2.5 pl-3 pr-5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {filteredEntries.map((entry) => (
                    <tr
                      key={entry.id}
                      className={`hover:bg-slate-50/70 ${
                        entry.status === 'reversed' ? 'opacity-60' : ''
                      }`}
                    >
                      <td className="py-3 pl-5 pr-3 whitespace-nowrap font-mono tabular-nums">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {entry.voucherNumber}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {entry.entryDate}
                        </p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <p className="text-slate-900 dark:text-slate-100">
                          <span className="font-mono text-slate-500 dark:text-slate-400">
                            Dr {entry.debitAccountCode}
                          </span>{' '}
                          {entry.debitAccountName}
                        </p>
                        <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                          <span className="font-mono text-slate-500 dark:text-slate-400">
                            Cr {entry.creditAccountCode}
                          </span>{' '}
                          {entry.creditAccountName}
                        </p>
                      </td>
                      <td className="py-3 px-3 max-w-[260px]">
                        <p className="text-slate-800 dark:text-slate-200 leading-snug">
                          {entry.narration}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {entry.clientName} ·{' '}
                          {entry.isSystemGenerated ? 'Auto-Posted' : 'Manual JV'}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatCurrencyINR(entry.amount)}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                        {entry.status === 'reversed' ? (
                          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            Reversed
                          </span>
                        ) : !entry.isSystemGenerated ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onEditJournalEntry(entry)}
                              aria-label={`Edit voucher ${entry.voucherNumber}`}
                              data-testid={`edit-jv-${entry.id}`}
                              title="Edit manual voucher"
                              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:border-blue-300 dark:hover:border-blue-400/50 transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onReverseJournalEntry(entry.id)}
                              className="px-2.5 py-1 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 rounded-lg hover:bg-amber-100"
                            >
                              Reverse
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteJournalEntry(entry)}
                              aria-label={`Delete voucher ${entry.voucherNumber}`}
                              data-testid={`delete-jv-${entry.id}`}
                              title="Delete manual voucher"
                              className="p-1.5 text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:border-red-300 dark:hover:border-red-700/80 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span
                            title="Derived from source Invoice, Expense, or Payroll entry — edit the source record to update"
                            className="text-xs font-medium text-emerald-700 dark:text-emerald-400"
                          >
                            Auto-Synced
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right Column: Post Manual Journal Voucher */}
        <aside className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Post Manual Journal Voucher
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
            Record accruals, GST challan offsets, bank transfers, or partner adjustments.
          </p>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label
                htmlFor="jv-debit-select"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Debit Account (Dr)
              </label>
              <select
                id="jv-debit-select"
                value={debitCode}
                onChange={(e) => setDebitCode(e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
              >
                {CHART_OF_ACCOUNTS.map((acc) => (
                  <option key={acc.code} value={acc.code}>
                    {acc.code} · {acc.name} ({acc.type})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="jv-credit-select"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Credit Account (Cr)
              </label>
              <select
                id="jv-credit-select"
                value={creditCode}
                onChange={(e) => setCreditCode(e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
              >
                {CHART_OF_ACCOUNTS.map((acc) => (
                  <option key={acc.code} value={acc.code}>
                    {acc.code} · {acc.name} ({acc.type})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="jv-amount-input"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Amount (₹)
                </label>
                <input
                  id="jv-amount-input"
                  type="number"
                  min="1"
                  step="1"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="25000"
                  className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
              <div>
                <label
                  htmlFor="jv-date-input"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Voucher Date
                </label>
                <input
                  id="jv-date-input"
                  type="date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 dark:border-slate-800 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="jv-client-select"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Client / Cost Center
              </label>
              <select
                id="jv-client-select"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="w-full px-2.5 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.siteCode} · {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="jv-narration-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Voucher Narration
              </label>
              <textarea
                id="jv-narration-input"
                rows={2}
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
                placeholder="e.g., Accrued quarterly audit compliance filing fee"
                className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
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
              {submitting ? 'Posting Voucher...' : 'Post Journal Voucher'}
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}
