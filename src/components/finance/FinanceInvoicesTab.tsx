import { useMemo, useState } from 'react';
import { Download, FileText, Palette, Pencil, Trash2 } from 'lucide-react';
import { ClientInvoice, ComplianceConfig, InvoiceStatus } from '../../types';
import { formatCurrencyINR } from '../../utils/calculations';
import { ArAgingBuckets, calculateDaysPastDue } from '../../utils/finance';

interface FinanceInvoicesTabProps {
  invoices: ClientInvoice[];
  arAging: ArAgingBuckets;
  complianceConfig?: ComplianceConfig;
  onUpdateInvoiceStatus: (
    invoiceId: string,
    status: InvoiceStatus
  ) => Promise<void>;
  onSelectInvoice: (invoice: ClientInvoice) => void;
  onDownloadInvoicePdf?: (invoice: ClientInvoice) => void;
  onEditInvoice: (invoice: ClientInvoice) => void;
  onDeleteInvoice: (invoice: ClientInvoice) => void;
  onCustomizeTemplate?: () => void;
}

export function FinanceInvoicesTab({
  invoices,
  arAging,
  complianceConfig,
  onUpdateInvoiceStatus,
  onSelectInvoice,
  onDownloadInvoicePdf,
  onEditInvoice,
  onDeleteInvoice,
  onCustomizeTemplate,
}: FinanceInvoicesTabProps) {
  const gstEnabled = complianceConfig?.gstEnabled ?? true;
  const tdsEnabled = complianceConfig?.tdsEnabled ?? true;
  const showTaxColumnMeta = gstEnabled || tdsEnabled;
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState<
    'all' | InvoiceStatus
  >('all');

  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      if (invoiceStatusFilter !== 'all' && inv.status !== invoiceStatusFilter) {
        return false;
      }
      return true;
    });
  }, [invoices, invoiceStatusFilter]);

  const invoiceStatusText = (status: InvoiceStatus) => {
    if (status === 'paid') return { label: 'Paid', cls: 'text-emerald-700 dark:text-emerald-400' };
    if (status === 'overdue') return { label: 'Overdue', cls: 'text-red-700 dark:text-red-400' };
    if (status === 'sent') return { label: 'Sent', cls: 'text-blue-700 dark:text-blue-300' };
    return { label: 'Draft', cls: 'text-slate-500 dark:text-slate-400' };
  };

  return (
    <div className="space-y-6">
      {/* AR Aging Strip */}
      <section aria-label="Accounts receivable aging">
        <div className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.03)] divide-y lg:divide-y-0 divide-x divide-slate-100 dark:divide-slate-800/80">
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Current (Not Yet Due)
            </p>
            <p className="mt-1.5 text-xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {formatCurrencyINR(arAging.current)}
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              1–30 Days Overdue
            </p>
            <p className="mt-1.5 text-xl font-semibold text-amber-700 dark:text-amber-400 font-mono tabular-nums">
              {formatCurrencyINR(arAging.days1To30)}
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              31–60 Days Overdue
            </p>
            <p className="mt-1.5 text-xl font-semibold text-red-700 dark:text-red-400 font-mono tabular-nums">
              {formatCurrencyINR(arAging.days31To60)}
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              60+ Days Overdue
            </p>
            <p className="mt-1.5 text-xl font-semibold text-red-800 dark:text-red-300 font-mono tabular-nums">
              {formatCurrencyINR(arAging.days60Plus)}
            </p>
          </div>
        </div>
      </section>

      {/* Filter & Invoice Register Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_3px_rgba(15,23,42,0.03)] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              ['all', 'paid', 'sent', 'overdue', 'draft'] as Array<
                'all' | InvoiceStatus
              >
            ).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setInvoiceStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium capitalize rounded-lg transition-colors ${
                  invoiceStatusFilter === st
                    ? 'bg-slate-900 dark:bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Click <strong className="text-slate-700 dark:text-slate-300">View</strong> to print with your brand or{' '}
              <strong className="text-slate-700 dark:text-slate-300">Edit</strong> to revise entries
            </span>
            {onCustomizeTemplate && (
              <button
                type="button"
                onClick={onCustomizeTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 border border-blue-200 dark:border-blue-400/30 rounded-lg hover:bg-blue-100 transition-colors whitespace-nowrap"
              >
                <Palette className="w-3.5 h-3.5" />
                Customize Invoice Template
              </button>
            )}
          </div>
        </div>

        {filteredInvoices.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              No invoices match the current filter.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Adjust the date range, search query, or status filter above.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/55 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 pl-5 pr-2">Bill #</th>
                  <th className="py-3 px-2.5">Client &amp; Services</th>
                  <th className="py-3 px-2.5 text-right">
                    {showTaxColumnMeta ? 'Fee & Taxes' : 'Bill Amount'}
                  </th>
                  <th className="py-3 px-2.5 text-right whitespace-nowrap">
                    {tdsEnabled ? 'Net Receivable' : 'Receivable'}
                  </th>
                  <th className="py-3 px-2.5">Due</th>
                  <th className="py-3 px-2">Status</th>
                  <th className="py-3 pl-2 pr-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {filteredInvoices.map((inv) => {
                  const st = invoiceStatusText(inv.status);
                  const daysOver = calculateDaysPastDue(
                    inv.dueDate,
                    inv.status
                  );
                  return (
                    <tr
                      key={inv.id}
                      data-testid={`invoice-row-${inv.id}`}
                      className="hover:bg-slate-50/60 dark:hover:bg-slate-800/60 transition-colors"
                    >
                      <td className="py-3.5 pl-5 pr-2 whitespace-nowrap">
                        <p className="font-mono font-semibold text-slate-900 dark:text-slate-100 text-xs">
                          {inv.invoiceNumber}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                          {inv.billingMonth}
                        </p>
                      </td>
                      <td className="py-3.5 px-2.5">
                        <p className="font-semibold text-slate-900 dark:text-slate-100 text-xs sm:text-sm">
                          {inv.clientName}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-[200px] truncate mt-0.5">
                          {inv.workScope}
                        </p>
                      </td>
                      <td className="py-3.5 px-2.5 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                        <p className="text-slate-900 dark:text-slate-100 font-medium">
                          {formatCurrencyINR(inv.subtotal)}
                        </p>
                        {((gstEnabled && inv.gstAmount > 0) ||
                          (tdsEnabled && inv.tdsAmount > 0)) && (
                          <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                            {[
                              gstEnabled && inv.gstAmount > 0
                                ? `+${formatCurrencyINR(inv.gstAmount)}`
                                : '',
                              tdsEnabled && inv.tdsAmount > 0
                                ? `−${formatCurrencyINR(inv.tdsAmount)}`
                                : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-2.5 text-right font-mono tabular-nums text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatCurrencyINR(inv.netReceivable)}
                      </td>
                      <td className="py-3.5 px-2.5 whitespace-nowrap font-mono tabular-nums text-[11px]">
                        <p className="text-slate-700 dark:text-slate-300">{inv.dueDate}</p>
                        {daysOver > 0 && (
                          <p className="text-[10.5px] text-red-700 dark:text-red-400 font-sans font-medium">
                            {daysOver}d past due
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-2 whitespace-nowrap">
                        <span className={`text-xs font-semibold ${st.cls}`}>
                          {st.label}
                        </span>
                      </td>
                      <td className="py-3.5 pl-2 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSelectInvoice(inv)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/70"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            View
                          </button>
                          {onDownloadInvoicePdf && (
                            <button
                              type="button"
                              onClick={() => onDownloadInvoicePdf(inv)}
                              aria-label={`Download PDF for invoice ${inv.invoiceNumber}`}
                              data-testid={`download-invoice-pdf-${inv.id}`}
                              title="Download branded PDF invoice"
                              className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-500/30 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors"
                            >
                              <Download className="w-3.5 h-3.5" />
                              PDF
                            </button>
                          )}
                          {inv.status === 'draft' && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateInvoiceStatus(inv.id, 'sent')
                              }
                              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/70"
                            >
                              Mark Sent
                            </button>
                          )}
                          {(inv.status === 'sent' ||
                            inv.status === 'overdue') && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateInvoiceStatus(inv.id, 'paid')
                              }
                              className="px-2.5 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                            >
                              Record Payment
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEditInvoice(inv)}
                            aria-label={`Edit invoice ${inv.invoiceNumber}`}
                            data-testid={`edit-invoice-${inv.id}`}
                            title="Revise posted invoice"
                            className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:border-blue-300 dark:hover:border-blue-400/50 transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteInvoice(inv)}
                            aria-label={`Delete invoice ${inv.invoiceNumber}`}
                            data-testid={`delete-invoice-${inv.id}`}
                            title="Delete invoice"
                            className="p-1.5 text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:border-red-300 dark:hover:border-red-700/80 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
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
  );
}
