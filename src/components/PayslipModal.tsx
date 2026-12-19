import { Download, Printer, X } from 'lucide-react';
import { InvoiceTemplate, PayrollPolicy, StaffPayrollRecord } from '../types';
import { formatCurrencyINR } from '../utils/calculations';
import { exportPayslipPdf } from '../utils/pdfExport';

interface PayslipModalProps {
  record: StaffPayrollRecord | null;
  policy: PayrollPolicy;
  template?: InvoiceTemplate;
  onClose: () => void;
}

export function PayslipModal({ record, policy, template, onClose }: PayslipModalProps) {
  if (!record) return null;

  const pfDeduction = Math.round(record.statutoryDeductions * 0.55);
  const ptAndTds = record.statutoryDeductions - pfDeduction;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[1px] overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payslip-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-2xl shadow-2xl overflow-hidden my-6">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-800/55">
          <div>
            <h2
              id="payslip-modal-title"
              className="text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              Monthly Salary Slip · {policy.monthKey}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {record.staff.name} — {record.staff.designation}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="download-payslip-pdf-btn"
              onClick={() => exportPayslipPdf(record, policy, template)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close salary slip"
              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-md"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6 text-xs">
          {/* Firm & Staff Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
            <div className="space-y-1">
              <p className="text-base font-bold text-slate-900 dark:text-slate-100 font-display tracking-tight">
                Nexta Professional
              </p>
              <p className="text-slate-600 dark:text-slate-300">
                Chartered Accountants &amp; Corporate Advisory
              </p>
              <p className="text-slate-500 dark:text-slate-400">
                Prestige Trade Tower, Palace Road, Bengaluru 560001
              </p>
            </div>
            <div className="sm:text-right space-y-1">
              <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400">
                Pay Period
              </p>
              <p className="text-sm font-mono font-semibold text-slate-900 dark:text-slate-100">
                {policy.monthKey}
              </p>
              <p className="text-slate-500 dark:text-slate-400">
                Performance Tier:{' '}
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                  {record.performance.tier} ({record.performance.performanceIndex}/100)
                </span>
              </p>
            </div>
          </div>

          {/* Employee & Attendance Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-slate-50/80 dark:bg-slate-800/65 border border-slate-200/80 dark:border-slate-800 rounded-lg p-3.5">
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Employee</p>
              <p className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                {record.staff.name}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {record.staff.department}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Hourly Site Rate</p>
              <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                ₹{record.staff.hourlyRate}/hr
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                OT {policy.overtimeMultiplier}x
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">GPS Verified Hours</p>
              <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                {record.totalSiteHours.toFixed(1)} hrs
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {record.regularHours.toFixed(1)} reg ·{' '}
                {record.overtimeHours.toFixed(1)} OT
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Multi-Site Mobility</p>
              <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                {record.distinctSitesVisited} client sites
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {record.siteShiftsCount} logged shifts
              </p>
            </div>
          </div>

          {/* Earnings vs Deductions Split */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="space-y-2.5">
              <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400 pb-1.5 border-b border-slate-200 dark:border-slate-800">
                Earnings
              </p>
              <dl className="space-y-2">
                <div className="flex justify-between">
                  <dt className="text-slate-600 dark:text-slate-300">Monthly Base Retainer</dt>
                  <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {formatCurrencyINR(record.baseSalary)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600 dark:text-slate-300">
                    Regular Site Hours ({record.regularHours.toFixed(1)}h)
                  </dt>
                  <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {formatCurrencyINR(record.regularSitePay)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600 dark:text-slate-300">
                    Overtime Pay ({record.overtimeHours.toFixed(1)}h)
                  </dt>
                  <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {formatCurrencyINR(record.overtimePay)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600 dark:text-slate-300">
                    Multi-Site Travel Allowance ({record.distinctSitesVisited} sites)
                  </dt>
                  <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {formatCurrencyINR(record.multiSiteAllowance)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600 dark:text-slate-300">
                    Performance Bonus ({record.performance.bonusPct}%)
                  </dt>
                  <dd className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-medium">
                    {formatCurrencyINR(record.performanceBonus)}
                  </dd>
                </div>
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-between font-semibold text-slate-900 dark:text-slate-100">
                  <dt>Gross Earnings</dt>
                  <dd className="font-mono tabular-nums">
                    {formatCurrencyINR(record.grossSalary)}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="space-y-2.5 flex flex-col justify-between">
              <div className="space-y-2.5">
                <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400 pb-1.5 border-b border-slate-200 dark:border-slate-800">
                  Statutory Deductions
                </p>
                <dl className="space-y-2">
                  <div className="flex justify-between">
                    <dt className="text-slate-600 dark:text-slate-300">Employee Provident Fund (PF)</dt>
                    <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatCurrencyINR(pfDeduction)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-600 dark:text-slate-300">
                      Professional Tax &amp; TDS (Sec 192)
                    </dt>
                    <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatCurrencyINR(ptAndTds)}
                    </dd>
                  </div>
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-between font-semibold text-slate-900 dark:text-slate-100">
                    <dt>Total Deductions</dt>
                    <dd className="font-mono tabular-nums text-red-700 dark:text-red-400">
                      − {formatCurrencyINR(record.statutoryDeductions)}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="mt-4 bg-slate-900 dark:bg-slate-800 text-white rounded-lg p-4 border border-slate-800 dark:border-slate-700 flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] text-slate-300">
                    Net Salary Payable
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Direct NEFT · ICICI Payroll A/c
                  </p>
                </div>
                <p className="text-lg font-bold font-mono tabular-nums">
                  {formatCurrencyINR(record.netSalary)}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/55 flex items-center justify-between">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            System-generated payslip verified against GPS duty logs
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/70"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
