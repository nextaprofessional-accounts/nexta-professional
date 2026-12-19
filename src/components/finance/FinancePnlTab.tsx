import { ArrowRight, Download } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ClientProfitabilityRow,
  ComplianceConfig,
  DetailedIncomeStatement,
  FinanceSummaryMetrics,
  StaffPayrollRecord,
} from '../../types';
import { formatCurrencyINR } from '../../utils/calculations';
import { getActiveDefaultTdsOption } from '../../utils/compliance';
import { useTheme } from '../../context/ThemeContext';

interface FinancePnlTabProps {
  monthKey: string;
  summary: FinanceSummaryMetrics;
  incomeStatement: DetailedIncomeStatement;
  clientProfitability: ClientProfitabilityRow[];
  payrollRecords: StaffPayrollRecord[];
  complianceConfig?: ComplianceConfig;
  onExportIncomeStatementCsv: () => void;
  onNavigateTab: (tab: 'invoices' | 'expenses' | 'ledger' | 'budgets') => void;
}

export function FinancePnlTab({
  monthKey,
  summary,
  incomeStatement,
  clientProfitability,
  payrollRecords,
  complianceConfig,
  onExportIncomeStatementCsv,
  onNavigateTab,
}: FinancePnlTabProps) {
  const { theme } = useTheme();
  const gstEnabled = complianceConfig?.gstEnabled ?? true;
  const tdsEnabled = complianceConfig?.tdsEnabled ?? true;
  const gstRateLabel = complianceConfig?.gstRatePct ?? 18;
  const defaultTds = complianceConfig
    ? getActiveDefaultTdsOption(complianceConfig)
    : undefined;
  const profitabilityChartData = clientProfitability.map((row) => ({
    name: row.siteCode,
    Revenue: row.billedRevenue,
    DirectCost: row.directLaborCost + row.directExpenseCost,
    GrossProfit: Math.max(0, row.grossProfit),
  }));

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
      <div className="xl:col-span-2 space-y-6">
        {/* Formal Monthly Profit & Loss (Income) Statement */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Monthly Profit &amp; Loss Statement ({monthKey})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Formal Schedule III style management income statement reconciling service-line revenue, direct site costs, payroll overhead, EBITDA, and PAT.
              </p>
            </div>
            <button
              type="button"
              onClick={onExportIncomeStatementCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors whitespace-nowrap self-start sm:self-auto"
            >
              <Download className="w-3.5 h-3.5" />
              Export P&amp;L CSV
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/65 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pl-5 pr-3">Statement Line Item</th>
                  <th className="py-2.5 px-3 text-right">Amount (INR)</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">% of Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs sm:text-sm">
                <tr className="bg-slate-50/50 dark:bg-slate-800/40">
                  <td
                    colSpan={3}
                    className="py-2 pl-5 pr-5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    {gstEnabled
                      ? 'I. Operating Revenue by Service Line (Excl. GST)'
                      : 'I. Operating Revenue by Service Line'}
                  </td>
                </tr>
                {incomeStatement.serviceLineRevenue.map((row) => (
                  <tr key={row.serviceLine} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/60">
                    <td className="py-2.5 pl-7 pr-3 text-slate-700 dark:text-slate-300">
                      {row.serviceLine}{' '}
                      <span className="text-xs text-slate-400 dark:text-slate-500">
                        · {row.invoiceCount}{' '}
                        {row.invoiceCount === 1 ? 'invoice' : 'invoices'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatCurrencyINR(row.revenueExclGst)}
                    </td>
                    <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {row.sharePct}%
                    </td>
                  </tr>
                ))}
                <tr className="bg-slate-50/70 dark:bg-slate-800/55 font-semibold text-slate-900 dark:text-slate-100">
                  <td className="py-2.5 pl-5 pr-3">
                    Total Operating Revenue
                  </td>
                  <td
                    data-testid="pnl-total-revenue"
                    className="py-2.5 px-3 text-right font-mono tabular-nums"
                  >
                    {formatCurrencyINR(incomeStatement.totalRevenue)}
                  </td>
                  <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums">
                    100%
                  </td>
                </tr>

                <tr className="bg-slate-50/50 dark:bg-slate-800/40">
                  <td
                    colSpan={3}
                    className="py-2 pl-5 pr-5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    II. Direct Cost of Services Rendered
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pl-7 pr-3 text-slate-700 dark:text-slate-300">
                    Direct Field Staff Site Labor (GPS Duty Logs × Hourly Rate)
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    − {formatCurrencyINR(incomeStatement.directSiteLabor)}
                  </td>
                  <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {incomeStatement.totalRevenue > 0
                      ? `${Math.round((incomeStatement.directSiteLabor / incomeStatement.totalRevenue) * 100)}%`
                      : '—'}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pl-7 pr-3 text-slate-700 dark:text-slate-300">
                    Direct Client Expenses (Site Travel, Filings &amp; Reimbursements)
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    − {formatCurrencyINR(incomeStatement.directClientExpenses)}
                  </td>
                  <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {incomeStatement.totalRevenue > 0
                      ? `${Math.round((incomeStatement.directClientExpenses / incomeStatement.totalRevenue) * 100)}%`
                      : '—'}
                  </td>
                </tr>
                <tr className="bg-slate-50/70 dark:bg-slate-800/55 font-semibold">
                  <td className="py-2.5 pl-5 pr-3 text-slate-900 dark:text-slate-100">
                    Gross Profit
                  </td>
                  <td
                    data-testid="pnl-gross-profit"
                    className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                      incomeStatement.grossProfit >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {formatCurrencyINR(incomeStatement.grossProfit)}
                  </td>
                  <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {incomeStatement.grossMarginPct}%
                  </td>
                </tr>

                <tr className="bg-slate-50/50 dark:bg-slate-800/40">
                  <td
                    colSpan={3}
                    className="py-2 pl-5 pr-5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                  >
                    III. Indirect Operating Overhead
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pl-7 pr-3 text-slate-700 dark:text-slate-300">
                    Unallocated Payroll Retainers, Multi-Site Allowances &amp; Performance Bonuses
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    − {formatCurrencyINR(incomeStatement.payrollOverhead)}
                  </td>
                  <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {incomeStatement.totalRevenue > 0
                      ? `${Math.round((incomeStatement.payrollOverhead / incomeStatement.totalRevenue) * 100)}%`
                      : '—'}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 pl-7 pr-3 text-slate-700 dark:text-slate-300">
                    Audit Software Subscriptions &amp; Firm Office Operations
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    − {formatCurrencyINR(incomeStatement.firmOperatingExpenses)}
                  </td>
                  <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {incomeStatement.totalRevenue > 0
                      ? `${Math.round((incomeStatement.firmOperatingExpenses / incomeStatement.totalRevenue) * 100)}%`
                      : '—'}
                  </td>
                </tr>
                <tr className="bg-slate-50/70 dark:bg-slate-800/55 font-semibold">
                  <td className="py-2.5 pl-5 pr-3 text-slate-900 dark:text-slate-100">
                    EBITDA / Net Operating Profit
                  </td>
                  <td
                    data-testid="pnl-ebitda"
                    className={`py-2.5 px-3 text-right font-mono tabular-nums ${
                      incomeStatement.ebitda >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {formatCurrencyINR(incomeStatement.ebitda)}
                  </td>
                  <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {incomeStatement.ebitdaMarginPct}%
                  </td>
                </tr>

                <tr>
                  <td className="py-2.5 pl-7 pr-3 text-slate-600 dark:text-slate-300">
                    Less: Corporate Tax Provision (Sec 115BAA ·{' '}
                    {incomeStatement.estimatedTaxRatePct}%)
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    − {formatCurrencyINR(incomeStatement.estimatedTaxProvision)}
                  </td>
                  <td className="py-2.5 pl-3 pr-5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {incomeStatement.totalRevenue > 0
                      ? `${Math.round((incomeStatement.estimatedTaxProvision / incomeStatement.totalRevenue) * 100)}%`
                      : '—'}
                  </td>
                </tr>
                <tr className="bg-slate-900 dark:bg-slate-800 text-white font-semibold">
                  <td className="py-3 pl-5 pr-3">
                    Estimated Profit After Tax (PAT)
                  </td>
                  <td
                    data-testid="pnl-pat"
                    className="py-3 px-3 text-right font-mono tabular-nums"
                  >
                    {formatCurrencyINR(incomeStatement.profitAfterTax)}
                  </td>
                  <td className="py-3 pl-3 pr-5 text-right font-mono tabular-nums">
                    {incomeStatement.patMarginPct}%
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Revenue vs Direct Cost vs Gross Profit Chart */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Client Engagement Revenue vs. Direct Cost (INR)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Compares billed professional fees against direct staff site labor and approved client expenses.
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={profitabilityChartData}
                margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={theme.chart.grid}
                  vertical={false}
                />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 12, fill: theme.chart.axis }}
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
                  dataKey="Revenue"
                  name="Billed Revenue"
                  fill={theme.chart.secondary}
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="DirectCost"
                  name="Direct Cost"
                  fill={theme.chart.warning}
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="GrossProfit"
                  name="Gross Profit"
                  fill={theme.chart.positive}
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Client Engagement Profitability Ledger */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Client Engagement Profitability Ledger
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Direct site hours costed at assigned staff hourly rates plus approved site reimbursements.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/65 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pl-5 pr-3">Client / Site</th>
                  <th className="py-2.5 px-3 text-right">Site Hrs</th>
                  <th className="py-2.5 px-3 text-right">Revenue</th>
                  <th className="py-2.5 px-3 text-right">Direct Labor</th>
                  <th className="py-2.5 px-3 text-right">Expenses</th>
                  <th className="py-2.5 px-3 text-right">Gross Profit</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Yield / Hr</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs sm:text-sm">
                {clientProfitability.map((row) => (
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
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {row.loggedHours.toFixed(1)}h
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 font-medium whitespace-nowrap">
                      {formatCurrencyINR(row.billedRevenue)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {formatCurrencyINR(row.directLaborCost)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {formatCurrencyINR(row.directExpenseCost)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          row.grossProfit >= 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {formatCurrencyINR(row.grossProfit)}
                      </span>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {row.marginPct}% margin
                      </div>
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {row.effectiveHourlyYield > 0
                        ? `${formatCurrencyINR(row.effectiveHourlyYield)}/h`
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Right Column: Statutory Tax Position + Cost Structure & Quick Links */}
      <div className="space-y-6">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {gstEnabled && tdsEnabled
                ? 'Statutory Tax Position (GST & TDS)'
                : gstEnabled
                  ? 'Statutory Tax Position (GST)'
                  : tdsEnabled
                    ? 'Statutory Tax Position (TDS)'
                    : 'Collections Summary'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {gstEnabled && tdsEnabled
                ? 'Monthly GSTR-3B liability and Form 26AS TDS credit summary.'
                : gstEnabled
                  ? 'Monthly GSTR-3B liability summary.'
                  : tdsEnabled
                    ? 'Form 26AS TDS credit summary (GST is turned off).'
                    : 'GST and TDS are turned off in Tax & Compliance.'}
            </p>
          </div>

          {(gstEnabled || tdsEnabled) && (
            <dl className="space-y-3 text-xs">
              {gstEnabled && (
                <>
                  <div className="flex items-center justify-between">
                    <dt className="text-slate-600 dark:text-slate-300">
                      Output GST Collected ({gstRateLabel}%)
                    </dt>
                    <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                      {formatCurrencyINR(summary.outputGstTotal)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-slate-600 dark:text-slate-300">
                      Less Input Tax Credit (ITC)
                    </dt>
                    <dd className="font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-400">
                      − {formatCurrencyINR(summary.inputGstCredit)}
                    </dd>
                  </div>
                  <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <dt className="font-semibold text-slate-900 dark:text-slate-100">
                      Net GST Payable (Cash Ledger)
                    </dt>
                    <dd className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 text-sm">
                      {formatCurrencyINR(summary.netGstPayable)}
                    </dd>
                  </div>
                </>
              )}
              {tdsEnabled && (
                <div
                  className={`flex items-center justify-between ${
                    gstEnabled
                      ? 'pt-2.5 border-t border-slate-100 dark:border-slate-800/80'
                      : ''
                  }`}
                >
                  <dt className="text-slate-600 dark:text-slate-300">
                    TDS Receivable (
                    {defaultTds
                      ? `${defaultTds.section} · ${defaultTds.ratePct}%`
                      : 'Sec 194J · 10%'}
                    )
                  </dt>
                  <dd className="font-mono tabular-nums font-semibold text-blue-700 dark:text-blue-300">
                    {formatCurrencyINR(summary.tdsReceivableTotal)}
                  </dd>
                </div>
              )}
            </dl>
          )}

          <div
            className={`${
              gstEnabled || tdsEnabled
                ? 'pt-3 border-t border-slate-100 dark:border-slate-800/80'
                : ''
            } space-y-1.5`}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600 dark:text-slate-300">
                Cash Realization Ratio
              </span>
              <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                {summary.collectionRatePct}%
              </span>
            </div>
            <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-600 rounded-full transition-all"
                style={{ width: `${summary.collectionRatePct}%` }}
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80">
            <button
              type="button"
              onClick={() => onNavigateTab('budgets')}
              className="text-xs font-medium text-blue-700 dark:text-blue-300 hover:text-blue-800 dark:hover:text-blue-200 inline-flex items-center gap-1"
            >
              {gstEnabled || tdsEnabled
                ? 'Open Full Tax & Compliance Register'
                : 'Open Tax & Compliance Setup'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Operating Outflow &amp; Claims Mix
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Live gross payroll linked with approved site reimbursements.
            </p>
          </div>

          <dl className="space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <dt className="text-slate-600 dark:text-slate-300">
                Monthly Gross Payroll ({payrollRecords.length} staff)
              </dt>
              <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                {formatCurrencyINR(summary.totalPayrollCost)}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-600 dark:text-slate-300">Approved &amp; Reimbursed Spend</dt>
              <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                {formatCurrencyINR(summary.totalOperatingExpenses)}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-600 dark:text-slate-300">
                Pending Staff Claims ({summary.pendingExpenseCount})
              </dt>
              <dd className="font-mono tabular-nums font-medium text-amber-700 dark:text-amber-400">
                {formatCurrencyINR(summary.pendingExpenseAmount)}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-600 dark:text-slate-300">Overdue Client AR</dt>
              <dd className="font-mono tabular-nums font-medium text-red-700 dark:text-red-400">
                {formatCurrencyINR(summary.overdueReceivable)}
              </dd>
            </div>
          </dl>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onNavigateTab('invoices')}
              className="text-xs font-medium text-blue-700 dark:text-blue-300 hover:text-blue-800 dark:hover:text-blue-200 inline-flex items-center gap-1"
            >
              Review Open AR
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('ledger')}
              className="text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1"
            >
              Inspect Trial Balance
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
