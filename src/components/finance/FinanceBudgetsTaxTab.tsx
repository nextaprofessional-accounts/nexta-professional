import { useState } from 'react';
import { Download } from 'lucide-react';
import {
  ClientBudgetVarianceRow,
  ClientInvoice,
  FinanceSummaryMetrics,
} from '../../types';
import { formatCurrencyINR } from '../../utils/calculations';

interface FinanceBudgetsTaxTabProps {
  monthKey: string;
  budgetVariances: ClientBudgetVarianceRow[];
  invoices: ClientInvoice[];
  summary: FinanceSummaryMetrics;
  onUpdateClientBudget: (
    clientId: string,
    monthlyFeeTarget: number,
    budgetedHours: number
  ) => void;
  onExportGstr1Csv: () => void;
}

export function FinanceBudgetsTaxTab({
  monthKey,
  budgetVariances,
  invoices,
  summary,
  onUpdateClientBudget,
  onExportGstr1Csv,
}: FinanceBudgetsTaxTabProps) {
  const [feeDrafts, setFeeDrafts] = useState<Record<string, string>>({});
  const [hourDrafts, setHourDrafts] = useState<Record<string, string>>({});
  const activeInvoices = invoices.filter((i) => i.status !== 'draft');
  const outputCgst = Math.round(summary.outputGstTotal / 2);
  const outputSgst = summary.outputGstTotal - outputCgst;
  const itcCgst = Math.round(summary.inputGstCredit / 2);
  const itcSgst = summary.inputGstCredit - itcCgst;
  const netCgstPayable = Math.max(0, outputCgst - itcCgst);
  const netSgstPayable = Math.max(0, outputSgst - itcSgst);

  const statusTone = (status: ClientBudgetVarianceRow['status']) => {
    if (status === 'Overrun') return 'text-red-700 dark:text-red-400';
    if (status === 'Near Limit') return 'text-amber-700 dark:text-amber-400';
    return 'text-emerald-700 dark:text-emerald-400';
  };

  const totalTargetFees = budgetVariances.reduce(
    (s, r) => s + r.monthlyFeeTarget,
    0
  );
  const totalActualBilled = budgetVariances.reduce(
    (s, r) => s + r.actualBilled,
    0
  );
  const totalBudgetHours = budgetVariances.reduce(
    (s, r) => s + r.budgetedHours,
    0
  );
  const totalActualHours = budgetVariances.reduce(
    (s, r) => s + r.actualHours,
    0
  );

  return (
    <div className="space-y-6">
      {/* Section 1: Client Retainer Budgets & Hours Variance Control */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Client Engagement Budgets &amp; Hours Variance Control
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Adjust monthly retainer fee targets and budgeted site hours to track scope burn and realization variance live.
            </p>
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
            Actual {totalActualHours.toFixed(1)}h / {totalBudgetHours.toFixed(1)}h
            budget · {formatCurrencyINR(totalActualBilled)} /{' '}
            {formatCurrencyINR(totalTargetFees)}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/65 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pl-5 pr-3">Client / Site</th>
                <th className="py-2.5 px-3 text-right">Monthly Target (₹)</th>
                <th className="py-2.5 px-3 text-right">Actual Billed</th>
                <th className="py-2.5 px-3 text-right">Budget Hrs</th>
                <th className="py-2.5 px-3 text-right">Logged Hrs</th>
                <th className="py-2.5 px-3">Hours Burn</th>
                <th className="py-2.5 px-3 text-right">Projected Margin</th>
                <th className="py-2.5 pl-3 pr-5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs sm:text-sm">
              {budgetVariances.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-10 px-5 text-center text-xs text-slate-500 dark:text-slate-400"
                  >
                    No client sites registered yet. Add clients in Practice Setup to configure monthly retainer fee targets and hour budgets.
                  </td>
                </tr>
              ) : (
                budgetVariances.map((row) => {
                  const feeVal =
                    feeDrafts[row.clientId] ?? String(row.monthlyFeeTarget);
                  const hrsVal =
                    hourDrafts[row.clientId] ?? String(row.budgetedHours);

                  const commitFee = () => {
                    const parsed = Number(feeVal);
                    if (!Number.isNaN(parsed) && parsed !== row.monthlyFeeTarget) {
                      onUpdateClientBudget(row.clientId, parsed, row.budgetedHours);
                    }
                    setFeeDrafts((prev) => {
                      const next = { ...prev };
                      delete next[row.clientId];
                      return next;
                    });
                  };

                  const commitHours = () => {
                    const parsed = Number(hrsVal);
                    if (!Number.isNaN(parsed) && parsed !== row.budgetedHours) {
                      onUpdateClientBudget(
                        row.clientId,
                        row.monthlyFeeTarget,
                        Math.max(1, parsed)
                      );
                    }
                    setHourDrafts((prev) => {
                      const next = { ...prev };
                      delete next[row.clientId];
                      return next;
                    });
                  };

                  return (
                    <tr key={row.clientId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/60">
                      <td className="py-3 pl-5 pr-3">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {row.clientName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono">{row.siteCode}</span> ·{' '}
                          {row.workCategory}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <label
                          htmlFor={`budget-fee-${row.clientId}`}
                          className="sr-only"
                        >
                          Monthly fee target for {row.clientName}
                        </label>
                        <input
                          id={`budget-fee-${row.clientId}`}
                          type="number"
                          min="0"
                          step="1000"
                          value={feeVal}
                          onChange={(e) =>
                            setFeeDrafts((prev) => ({
                              ...prev,
                              [row.clientId]: e.target.value,
                            }))
                          }
                          onBlur={commitFee}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') e.currentTarget.blur();
                          }}
                          className="w-28 px-2 py-1 text-right text-xs font-mono tabular-nums border border-slate-200 dark:border-slate-800 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                        />
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {formatCurrencyINR(row.actualBilled)}
                        </p>
                        <p
                          className={`text-[11px] ${
                            row.feeVariance >= 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {row.feeVariance >= 0 ? '+' : ''}
                          {formatCurrencyINR(row.feeVariance)}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <label
                          htmlFor={`budget-hrs-${row.clientId}`}
                          className="sr-only"
                        >
                          Budgeted hours for {row.clientName}
                        </label>
                        <input
                          id={`budget-hrs-${row.clientId}`}
                          type="number"
                          min="1"
                          step="1"
                          value={hrsVal}
                          onChange={(e) =>
                            setHourDrafts((prev) => ({
                              ...prev,
                              [row.clientId]: e.target.value,
                            }))
                          }
                          onBlur={commitHours}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') e.currentTarget.blur();
                          }}
                          className="w-20 px-2 py-1 text-right text-xs font-mono tabular-nums border border-slate-200 dark:border-slate-800 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                        />
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        <p>{row.actualHours.toFixed(1)}h</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {row.hoursVariance >= 0
                            ? `${row.hoursVariance.toFixed(1)}h left`
                            : `${Math.abs(row.hoursVariance).toFixed(1)}h over`}
                        </p>
                      </td>
                      <td className="py-3 px-3 min-w-[120px]">
                        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums mb-1">
                          <span className="text-slate-700 dark:text-slate-300">{row.hoursBurnPct}%</span>
                        </div>
                        <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              row.status === 'Overrun'
                                ? 'bg-red-600'
                                : row.status === 'Near Limit'
                                  ? 'bg-amber-600'
                                  : 'bg-emerald-600'
                            }`}
                            style={{ width: `${Math.min(100, row.hoursBurnPct)}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {row.projectedMarginPct}%
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${statusTone(row.status)}`}
                        >
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 2: GSTR-1 / GSTR-3B & TDS Sec 194J Statutory Register */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                GSTR-3B Monthly Computation ({monthKey})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Intra-state CGST 9% + SGST 9% net cash challan summary.
              </p>
            </div>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  <th className="py-2 px-3 font-medium">Tax Head</th>
                  <th className="py-2 px-2 text-right font-medium">CGST</th>
                  <th className="py-2 px-2 text-right font-medium">SGST</th>
                  <th className="py-2 px-3 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums whitespace-nowrap">
                <tr>
                  <td className="py-2.5 px-3 font-sans text-slate-700 dark:text-slate-300">
                    Output Tax (18%)
                  </td>
                  <td className="py-2.5 px-2 text-right text-slate-900 dark:text-slate-100">
                    {formatCurrencyINR(outputCgst)}
                  </td>
                  <td className="py-2.5 px-2 text-right text-slate-900 dark:text-slate-100">
                    {formatCurrencyINR(outputSgst)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-semibold text-slate-900 dark:text-slate-100">
                    {formatCurrencyINR(summary.outputGstTotal)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-sans text-slate-700 dark:text-slate-300">
                    Less: Eligible ITC
                  </td>
                  <td className="py-2.5 px-2 text-right text-emerald-700 dark:text-emerald-400">
                    −{formatCurrencyINR(itcCgst)}
                  </td>
                  <td className="py-2.5 px-2 text-right text-emerald-700 dark:text-emerald-400">
                    −{formatCurrencyINR(itcSgst)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-semibold text-emerald-700 dark:text-emerald-400">
                    −{formatCurrencyINR(summary.inputGstCredit)}
                  </td>
                </tr>
                <tr className="bg-slate-50 dark:bg-slate-800/70 font-semibold text-slate-900 dark:text-slate-100">
                  <td className="py-2.5 px-3 font-sans">Net Cash Payable</td>
                  <td className="py-2.5 px-2 text-right">
                    {formatCurrencyINR(netCgstPayable)}
                  </td>
                  <td className="py-2.5 px-2 text-right">
                    {formatCurrencyINR(netSgstPayable)}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {formatCurrencyINR(summary.netGstPayable)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs">
            <span className="text-slate-600 dark:text-slate-300">Form 26AS TDS Credit (194J)</span>
            <span className="font-mono tabular-nums font-semibold text-blue-700 dark:text-blue-300">
              {formatCurrencyINR(summary.tdsReceivableTotal)}
            </span>
          </div>

          <button
            type="button"
            onClick={onExportGstr1Csv}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Export GSTR-1 B2B Sales Register CSV
          </button>
        </section>

        {/* Right 2 Cols: Client-wise GSTR-1 & TDS 26AS Schedule */}
        <section className="xl:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              GSTR-1 B2B Outward Supplies &amp; TDS Sec 194J Schedule
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Invoice-level taxable value, CGST/SGST split, and TDS receivable for quarterly Form 26AS reconciliation.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/65 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pl-5 pr-3">Invoice #</th>
                  <th className="py-2.5 px-3">Client</th>
                  <th className="py-2.5 px-3 text-right">Taxable Value</th>
                  <th className="py-2.5 px-3 text-right">CGST (9%)</th>
                  <th className="py-2.5 px-3 text-right">SGST (9%)</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">
                    TDS 194J (10%)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {activeInvoices.map((inv) => {
                  const cgst = Math.round(inv.gstAmount / 2);
                  const sgst = inv.gstAmount - cgst;
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/60">
                      <td className="py-3 pl-5 pr-3 font-mono font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {inv.invoiceNumber}
                      </td>
                      <td className="py-3 px-3 text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {inv.clientName}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatCurrencyINR(inv.subtotal)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatCurrencyINR(cgst)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatCurrencyINR(sgst)}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right font-mono tabular-nums font-medium text-blue-700 dark:text-blue-300 whitespace-nowrap">
                        {formatCurrencyINR(inv.tdsAmount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 font-semibold text-xs text-slate-900 dark:text-slate-100">
                  <td colSpan={2} className="py-3 pl-5 pr-3">
                    Total B2B Taxable &amp; Statutory Credits
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatCurrencyINR(summary.totalRevenueExclGst)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatCurrencyINR(outputCgst)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatCurrencyINR(outputSgst)}
                  </td>
                  <td className="py-3 pl-3 pr-5 text-right font-mono tabular-nums text-blue-700 dark:text-blue-300 whitespace-nowrap">
                    {formatCurrencyINR(summary.tdsReceivableTotal)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
