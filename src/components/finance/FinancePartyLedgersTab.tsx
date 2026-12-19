import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Download,
  Search,
} from 'lucide-react';
import {
  ExpenseStatus,
  InvoiceStatus,
  PayableLedgerEntry,
  PayablePartySummary,
  ReceivableLedgerEntry,
  ReceivablePartySummary,
} from '../../types';
import { formatCurrencyINR } from '../../utils/calculations';

interface FinancePartyLedgersTabProps {
  receivables: {
    entries: ReceivableLedgerEntry[];
    parties: ReceivablePartySummary[];
    totals: {
      totalBilledInclGst: number;
      totalTdsDeducted: number;
      totalNetReceivable: number;
      totalCollected: number;
      totalOutstanding: number;
      totalOverdue: number;
    };
  };
  payables: {
    entries: PayableLedgerEntry[];
    parties: PayablePartySummary[];
    totals: {
      totalPayable: number;
      totalPaid: number;
      totalOutstanding: number;
      pendingExpenseCount: number;
    };
  };
  onUpdateInvoiceStatus: (
    invoiceId: string,
    status: InvoiceStatus
  ) => Promise<void>;
  onUpdateExpenseStatus: (
    expenseId: string,
    status: ExpenseStatus
  ) => Promise<void>;
  onExportReceivablesCsv: () => void;
  onExportPayablesCsv: () => void;
}

type LedgerMode = 'receivables' | 'payables';

export function FinancePartyLedgersTab({
  receivables,
  payables,
  onUpdateInvoiceStatus,
  onUpdateExpenseStatus,
  onExportReceivablesCsv,
  onExportPayablesCsv,
}: FinancePartyLedgersTabProps) {
  const [mode, setMode] = useState<LedgerMode>('receivables');
  const [query, setQuery] = useState('');
  const [partyFilter, setPartyFilter] = useState<string>('all');

  const handleSwitchMode = (next: LedgerMode) => {
    setMode(next);
    setPartyFilter('all');
    setQuery('');
  };

  const filteredArEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return receivables.entries.filter((entry) => {
      if (partyFilter !== 'all' && entry.clientId !== partyFilter) return false;
      if (!q) return true;
      return [
        entry.invoiceNumber,
        entry.clientName,
        entry.workScope,
        entry.status,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [receivables.entries, partyFilter, query]);

  const filteredApEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return payables.entries.filter((entry) => {
      const partyKey = `${entry.partyName}__${entry.category}`;
      if (partyFilter !== 'all' && partyKey !== partyFilter) return false;
      if (!q) return true;
      return [
        entry.refNumber,
        entry.partyName,
        entry.category,
        entry.description,
        entry.status,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [payables.entries, partyFilter, query]);

  const arStatusLabel = (entry: ReceivableLedgerEntry) => {
    if (entry.status === 'paid') {
      return { text: 'Received', cls: 'text-emerald-700 dark:text-emerald-400' };
    }
    if (entry.status === 'overdue' || entry.daysPastDue > 0) {
      return {
        text: `Overdue (${entry.daysPastDue}d)`,
        cls: 'text-red-700 dark:text-red-400',
      };
    }
    return { text: 'Pending', cls: 'text-amber-700 dark:text-amber-400' };
  };

  const apStatusLabel = (status: PayableLedgerEntry['status']) => {
    if (status === 'paid') {
      return { text: 'Paid', cls: 'text-emerald-700 dark:text-emerald-400' };
    }
    if (status === 'approved') {
      return { text: 'Approved', cls: 'text-blue-700 dark:text-blue-300' };
    }
    return { text: 'Pending', cls: 'text-amber-700 dark:text-amber-400' };
  };

  return (
    <div className="space-y-6" data-testid="party-ledgers-tab">
      {/* Switcher + Export Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Choose receivables or payables ledger"
          className="inline-flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'receivables'}
            data-testid="ledger-mode-receivables"
            onClick={() => handleSwitchMode('receivables')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              mode === 'receivables'
                ? 'bg-slate-900 dark:bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <ArrowDownLeft className="w-4 h-4 shrink-0" />
            Receivables Ledger (AR)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'payables'}
            data-testid="ledger-mode-payables"
            onClick={() => handleSwitchMode('payables')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              mode === 'payables'
                ? 'bg-slate-900 dark:bg-blue-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <ArrowUpRight className="w-4 h-4 shrink-0" />
            Payables Ledger (AP)
          </button>
        </div>

        <button
          type="button"
          onClick={
            mode === 'receivables'
              ? onExportReceivablesCsv
              : onExportPayablesCsv
          }
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Export {mode === 'receivables' ? 'Receivables' : 'Payables'} CSV
        </button>
      </div>

      {/* RECEIVABLES VIEW */}
      {mode === 'receivables' && (
        <div className="space-y-6">
          {/* AR Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.03)] divide-y lg:divide-y-0 divide-x divide-slate-100 dark:divide-slate-800/80">
            <div className="p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total Billed (Incl. GST)
              </p>
              <p className="mt-1.5 text-xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                {formatCurrencyINR(receivables.totals.totalBilledInclGst)}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Collected
              </p>
              <p className="mt-1.5 text-xl font-semibold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                {formatCurrencyINR(receivables.totals.totalCollected)}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Pending Receivable
              </p>
              <p className="mt-1.5 text-xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                {formatCurrencyINR(receivables.totals.totalOutstanding)}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Overdue Balance
              </p>
              <p className="mt-1.5 text-xl font-semibold text-red-700 dark:text-red-400 font-mono tabular-nums">
                {formatCurrencyINR(receivables.totals.totalOverdue)}
              </p>
            </div>
          </div>

          {/* Client-Wise Summary */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Client-Wise Balance Summary
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Click a client row to filter the detailed ledger below.
                </p>
              </div>
              {partyFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setPartyFilter('all')}
                  className="text-xs font-medium text-blue-700 dark:text-blue-300 hover:underline"
                >
                  Show all clients
                </button>
              )}
            </div>
            {receivables.parties.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No posted bills yet. Create and send an invoice to populate client receivables.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/55 text-slate-500 dark:text-slate-400 font-medium">
                      <th className="py-3 pl-6 pr-3">Client Name</th>
                      <th className="py-3 px-3 text-right">Bills</th>
                      <th className="py-3 px-3 text-right">Total Billed</th>
                      <th className="py-3 px-3 text-right">TDS Deducted</th>
                      <th className="py-3 px-3 text-right">Collected</th>
                      <th className="py-3 px-3 text-right">Pending Balance</th>
                      <th className="py-3 pl-3 pr-6 text-right">Overdue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {receivables.parties.map((p) => {
                      const active = partyFilter === p.clientId;
                      return (
                        <tr
                          key={p.clientId}
                          onClick={() =>
                            setPartyFilter(active ? 'all' : p.clientId)
                          }
                          className={`cursor-pointer transition-colors ${
                            active
                              ? 'bg-blue-50/60 dark:bg-blue-500/10'
                              : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <td className="py-3 pl-6 pr-3 font-semibold text-slate-900 dark:text-slate-100">
                            {p.clientName}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {p.invoiceCount}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                            {formatCurrencyINR(p.totalBilledInclGst)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                            {formatCurrencyINR(p.totalTdsDeducted)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                            {formatCurrencyINR(p.totalCollected)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                            {formatCurrencyINR(p.outstandingBalance)}
                          </td>
                          <td className="py-3 pl-3 pr-6 text-right font-mono tabular-nums text-red-700 dark:text-red-400">
                            {p.overdueBalance > 0
                              ? formatCurrencyINR(p.overdueBalance)
                              : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Detailed AR Ledger */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Detailed Receivables Ledger
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Bill-by-bill collections with running pending balance.
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search bill #, client, task..."
                  className="w-full h-9 pl-8 pr-3 text-xs bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-700 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            {filteredArEntries.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No receivable entries match your filter.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/55 text-slate-500 dark:text-slate-400 font-medium">
                      <th className="py-3 pl-6 pr-3">Date / Bill #</th>
                      <th className="py-3 px-3">Client &amp; Work</th>
                      <th className="py-3 px-3 text-right">Net Receivable</th>
                      <th className="py-3 px-3 text-right">Received</th>
                      <th className="py-3 px-3 text-right">Balance Due</th>
                      <th className="py-3 px-3 text-right">Running Bal.</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 pl-3 pr-6 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredArEntries.map((entry) => {
                      const st = arStatusLabel(entry);
                      return (
                        <tr
                          key={entry.id}
                          className="hover:bg-slate-50/60 dark:hover:bg-slate-800/50"
                        >
                          <td className="py-3.5 pl-6 pr-3 whitespace-nowrap font-mono">
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              {entry.invoiceNumber}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {entry.issueDate} · Due {entry.dueDate}
                            </p>
                          </td>
                          <td className="py-3.5 px-3">
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              {entry.clientName}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-[230px] truncate">
                              {entry.workScope}
                            </p>
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                            {formatCurrencyINR(entry.netReceivable)}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                            {formatCurrencyINR(entry.receivedAmount)}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {formatCurrencyINR(entry.balanceDue)}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {formatCurrencyINR(entry.runningBalance)}
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <span className={`font-semibold ${st.cls}`}>
                              {st.text}
                            </span>
                          </td>
                          <td className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap">
                            {entry.balanceDue > 0 ? (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateInvoiceStatus(entry.invoiceId, 'paid')
                                }
                                data-testid={`ar-record-receipt-${entry.invoiceId}`}
                                className="px-2.5 py-1.5 text-[11px] font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                              >
                                Record Receipt
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Cleared
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* PAYABLES VIEW */}
      {mode === 'payables' && (
        <div className="space-y-6">
          {/* AP Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.03)] divide-y lg:divide-y-0 divide-x divide-slate-100 dark:divide-slate-800/80">
            <div className="p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total Payable
              </p>
              <p className="mt-1.5 text-xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                {formatCurrencyINR(payables.totals.totalPayable)}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Paid Out
              </p>
              <p className="mt-1.5 text-xl font-semibold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                {formatCurrencyINR(payables.totals.totalPaid)}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Pending to Pay
              </p>
              <p className="mt-1.5 text-xl font-semibold text-amber-700 dark:text-amber-400 font-mono tabular-nums">
                {formatCurrencyINR(payables.totals.totalOutstanding)}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Pending Expense Bills
              </p>
              <p className="mt-1.5 text-xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                {payables.totals.pendingExpenseCount}
              </p>
            </div>
          </div>

          {/* Party-Wise Payables Summary */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Payee-Wise Balance Summary
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Includes staff/vendor expenses, monthly payroll, PF/PT withholdings, and net GST payable.
                </p>
              </div>
              {partyFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setPartyFilter('all')}
                  className="text-xs font-medium text-blue-700 dark:text-blue-300 hover:underline"
                >
                  Show all payees
                </button>
              )}
            </div>
            {payables.parties.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No payables recorded yet. Add expenses, payroll, or tax bills to track dues.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/55 text-slate-500 dark:text-slate-400 font-medium">
                      <th className="py-3 pl-6 pr-3">Payee / Authority</th>
                      <th className="py-3 px-3">Category</th>
                      <th className="py-3 px-3 text-right">Items</th>
                      <th className="py-3 px-3 text-right">Total Payable</th>
                      <th className="py-3 px-3 text-right">Paid</th>
                      <th className="py-3 pl-3 pr-6 text-right">Balance Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {payables.parties.map((p) => {
                      const active = partyFilter === p.partyId;
                      return (
                        <tr
                          key={p.partyId}
                          onClick={() =>
                            setPartyFilter(active ? 'all' : p.partyId)
                          }
                          className={`cursor-pointer transition-colors ${
                            active
                              ? 'bg-blue-50/60 dark:bg-blue-500/10'
                              : 'hover:bg-slate-50/60 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <td className="py-3 pl-6 pr-3 font-semibold text-slate-900 dark:text-slate-100">
                            {p.partyName}
                          </td>
                          <td className="py-3 px-3 text-slate-600 dark:text-slate-400">
                            {p.category}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                            {p.itemCount}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200">
                            {formatCurrencyINR(p.totalPayable)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                            {formatCurrencyINR(p.totalPaid)}
                          </td>
                          <td className="py-3 pl-3 pr-6 text-right font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400">
                            {formatCurrencyINR(p.outstandingBalance)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Detailed AP Ledger */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Detailed Payables Ledger
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Item-by-item dues with running unpaid balance.
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search payee, ref, category..."
                  className="w-full h-9 pl-8 pr-3 text-xs bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-700 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            {filteredApEntries.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No payable entries match your filter.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/55 text-slate-500 dark:text-slate-400 font-medium">
                      <th className="py-3 pl-6 pr-3">Ref / Date</th>
                      <th className="py-3 px-3">Payee &amp; Details</th>
                      <th className="py-3 px-3 text-right">Amount</th>
                      <th className="py-3 px-3 text-right">Paid</th>
                      <th className="py-3 px-3 text-right">Balance Due</th>
                      <th className="py-3 px-3 text-right">Running Bal.</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 pl-3 pr-6 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredApEntries.map((entry) => {
                      const st = apStatusLabel(entry.status);
                      return (
                        <tr
                          key={entry.id}
                          className="hover:bg-slate-50/60 dark:hover:bg-slate-800/50"
                        >
                          <td className="py-3.5 pl-6 pr-3 whitespace-nowrap font-mono">
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              {entry.refNumber}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {entry.entryDate}
                            </p>
                          </td>
                          <td className="py-3.5 px-3">
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              {entry.partyName}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-[260px] truncate">
                              {entry.description}
                            </p>
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                            {formatCurrencyINR(entry.amount)}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                            {formatCurrencyINR(entry.paidAmount)}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {formatCurrencyINR(entry.balanceDue)}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {formatCurrencyINR(entry.runningBalance)}
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <span className={`font-semibold ${st.cls}`}>
                              {st.text}
                            </span>
                          </td>
                          <td className="py-3.5 pl-3 pr-6 text-right whitespace-nowrap">
                            {entry.canMarkPaid ? (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateExpenseStatus(
                                    entry.sourceId,
                                    'reimbursed'
                                  )
                                }
                                data-testid={`ap-mark-paid-${entry.sourceId}`}
                                className="px-2.5 py-1.5 text-[11px] font-medium text-white bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 rounded-lg transition-colors"
                              >
                                Mark Paid
                              </button>
                            ) : entry.balanceDue === 0 ? (
                              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Settled
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                                Scheduled
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
