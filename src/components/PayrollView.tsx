import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  Pencil,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  AccountingTask,
  ClientSite,
  DutyLog,
  InvoiceTemplate,
  PayrollPolicy,
  StaffMember,
  StaffPayrollRecord,
} from '../types';
import { EditDutyLogInput } from '../hooks/useNextaWorkspace';
import {
  calculateMonthlyPayroll,
  formatCurrencyINR,
  generatePayrollCsv,
} from '../utils/calculations';
import { exportPayrollStatementPdf } from '../utils/pdfExport';
import {
  DateRangeFilter,
  DEFAULT_DATE_RANGE_FILTER,
  isDateInRange,
  matchesSearch,
} from '../utils/filters';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { EditDutyLogModal } from './EditEntryModals';
import { ModuleFilterBar } from './ModuleFilterBar';
import { PayslipModal } from './PayslipModal';
import { StaffAvatar } from './StaffAvatar';

interface PayrollViewProps {
  records: StaffPayrollRecord[];
  staff: StaffMember[];
  clients: ClientSite[];
  dutyLogs: DutyLog[];
  tasks: AccountingTask[];
  policy: PayrollPolicy;
  invoiceTemplate?: InvoiceTemplate;
  onUpdatePolicy: (partial: Partial<PayrollPolicy>) => void;
  onEditDutyLog: (logId: string, input: EditDutyLogInput) => Promise<void>;
  onDeleteDutyLog: (logId: string) => Promise<void>;
}

export function PayrollView({
  records,
  staff,
  clients,
  dutyLogs,
  tasks,
  policy,
  invoiceTemplate,
  onUpdatePolicy,
  onEditDutyLog,
  onDeleteDutyLog,
}: PayrollViewProps) {
  const [filter, setFilter] = useState<DateRangeFilter>(
    DEFAULT_DATE_RANGE_FILTER
  );
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [expandedStaffId, setExpandedStaffId] = useState<string | null>(
    records[0]?.staff.id || null
  );
  const [selectedPayslipStaffId, setSelectedPayslipStaffId] = useState<
    string | null
  >(null);
  const [showPolicyControls, setShowPolicyControls] = useState(false);
  const [policyDraft, setPolicyDraft] = useState<Partial<Record<keyof PayrollPolicy, string>>>({});
  const [exportMessage, setExportMessage] = useState('');
  const [editingLog, setEditingLog] = useState<DutyLog | null>(null);
  const [deletingLog, setDeletingLog] = useState<DutyLog | null>(null);

  const commitPolicyField = (
    field:
      | 'overtimeThresholdHours'
      | 'overtimeMultiplier'
      | 'multiSiteAllowancePerSite'
      | 'bonusTierHighPct'
      | 'bonusTierMidPct',
    min: number,
    max: number
  ) => {
    const raw = policyDraft[field];
    if (raw === undefined) return;
    const parsed = Number(raw);
    if (!Number.isNaN(parsed)) {
      const clamped = Math.max(min, Math.min(max, parsed));
      if (clamped !== policy[field]) {
        onUpdatePolicy({ [field]: clamped });
      }
    }
    setPolicyDraft((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const departments = useMemo(
    () => Array.from(new Set(staff.map((s) => s.department))),
    [staff]
  );

  // Dynamically recompute payroll when a From/To date window is active
  const periodRecords = useMemo(() => {
    if (!filter.fromDate && !filter.toDate) {
      return records;
    }
    const windowedLogs = dutyLogs.filter((l) =>
      isDateInRange(l.workDate, filter.fromDate, filter.toDate)
    );
    const windowedTasks = tasks.filter((t) =>
      isDateInRange(t.dueDate, filter.fromDate, filter.toDate)
    );
    return calculateMonthlyPayroll(staff, windowedLogs, windowedTasks, policy);
  }, [records, staff, dutyLogs, tasks, policy, filter.fromDate, filter.toDate]);

  const filteredRecords = useMemo(() => {
    return periodRecords.filter((r) => {
      if (
        departmentFilter !== 'all' &&
        r.staff.department !== departmentFilter
      ) {
        return false;
      }
      return matchesSearch(filter.search, [
        r.staff.name,
        r.staff.designation,
        r.staff.department,
        r.performance.tier,
        ...r.shiftLogs.map((l) => l.clientName),
      ]);
    });
  }, [periodRecords, departmentFilter, filter.search]);

  const selectedPayslipRecord =
    filteredRecords.find((r) => r.staff.id === selectedPayslipStaffId) ||
    periodRecords.find((r) => r.staff.id === selectedPayslipStaffId) ||
    null;

  const totals = filteredRecords.reduce(
    (acc, r) => ({
      hours: acc.hours + r.totalSiteHours,
      overtime: acc.overtime + r.overtimeHours,
      base: acc.base + r.baseSalary,
      sitePay: acc.sitePay + r.regularSitePay + r.overtimePay,
      allowance: acc.allowance + r.multiSiteAllowance,
      bonus: acc.bonus + r.performanceBonus,
      deductions: acc.deductions + r.statutoryDeductions,
      net: acc.net + r.netSalary,
    }),
    {
      hours: 0,
      overtime: 0,
      base: 0,
      sitePay: 0,
      allowance: 0,
      bonus: 0,
      deductions: 0,
      net: 0,
    }
  );

  const handleExportCsv = () => {
    const csv = generatePayrollCsv(filteredRecords, policy.monthKey);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nexta-professional-payroll-${policy.monthKey}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setExportMessage(
      `Exported payroll register (${filteredRecords.length} staff) for ${policy.monthKey}`
    );
  };

  const handleExportPdf = () => {
    const windowLabel =
      filter.fromDate || filter.toDate
        ? `${filter.fromDate || 'Start'} to ${filter.toDate || 'Latest'}`
        : undefined;
    const filename = exportPayrollStatementPdf(
      filteredRecords,
      policy,
      invoiceTemplate,
      {
        departmentLabel: departmentFilter,
        windowLabel,
      }
    );
    setExportMessage(
      `Downloaded ${filename} (${filteredRecords.length} staff)`
    );
  };

  return (
    <div className="space-y-7">
      {/* Summary Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Monthly Salary &amp; Performance Register
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Period{' '}
            <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
              {policy.monthKey}
            </span>{' '}
            · Live calculation from GPS site hours, multi-site mobility, and audit performance index.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowPolicyControls((v) => !v)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-xl border transition-colors whitespace-nowrap ${
              showPolicyControls
                ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-500'
                : 'text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            {showPolicyControls ? 'Hide Formula' : 'Configure Formula'}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button
            type="button"
            data-testid="export-payroll-pdf-btn"
            onClick={handleExportPdf}
            disabled={filteredRecords.length === 0}
            title={
              filteredRecords.length === 0
                ? 'Add staff payroll entries to export a PDF statement'
                : 'Download formatted A4 Monthly Payroll Statement PDF'
            }
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-xl hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shadow-xs"
          >
            <FileText className="w-4 h-4" />
            Export Payroll PDF
          </button>
        </div>
      </div>

      {exportMessage && (
        <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">{exportMessage}</p>
      )}

      {/* Universal Search & Shift-Date Filter Bar */}
      <ModuleFilterBar
        value={filter}
        onChange={setFilter}
        searchPlaceholder="Search staff by name, designation, department, tier, or client site..."
        dateLabel="Shift Window"
        resultCount={filteredRecords.length}
        totalCount={records.length}
        resultLabel="staff sheets"
        hasExtraActive={departmentFilter !== 'all'}
        onResetExtra={() => setDepartmentFilter('all')}
        testIdPrefix="payroll"
        extraControls={
          <select
            aria-label="Filter payroll by department"
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="h-9 px-3 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900"
          >
            <option value="all">All Practice Groups</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
        }
      />

      {/* Collapsible Configurable Payroll Formula Strip */}
      {showPolicyControls && (
        <section
          aria-label="Payroll calculation rules"
          className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.03)] p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Active Compensation Formula Rules
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Changes recalculate all staff net salaries and payslips immediately
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label
                htmlFor="policy-ot-threshold"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
              >
                OT Threshold (hrs/mo)
              </label>
              <input
                id="policy-ot-threshold"
                type="number"
                min={10}
                max={300}
                value={
                  policyDraft.overtimeThresholdHours ??
                  String(policy.overtimeThresholdHours)
                }
                onChange={(e) =>
                  setPolicyDraft((prev) => ({
                    ...prev,
                    overtimeThresholdHours: e.target.value,
                  }))
                }
                onBlur={() => commitPolicyField('overtimeThresholdHours', 10, 300)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
                className="w-full h-10 px-3 text-sm font-mono tabular-nums border border-slate-200 dark:border-slate-800 rounded-xl"
              />
            </div>

            <div>
              <label
                htmlFor="policy-ot-mult"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
              >
                OT Multiplier (x)
              </label>
              <input
                id="policy-ot-mult"
                type="number"
                step={0.1}
                min={1}
                max={3}
                value={
                  policyDraft.overtimeMultiplier ??
                  String(policy.overtimeMultiplier)
                }
                onChange={(e) =>
                  setPolicyDraft((prev) => ({
                    ...prev,
                    overtimeMultiplier: e.target.value,
                  }))
                }
                onBlur={() => commitPolicyField('overtimeMultiplier', 1, 3)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
                className="w-full h-10 px-3 text-sm font-mono tabular-nums border border-slate-200 dark:border-slate-800 rounded-xl"
              />
            </div>

            <div>
              <label
                htmlFor="policy-site-allowance"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
              >
                Multi-Site Allowance (₹)
              </label>
              <input
                id="policy-site-allowance"
                type="number"
                step={50}
                min={0}
                max={10000}
                value={
                  policyDraft.multiSiteAllowancePerSite ??
                  String(policy.multiSiteAllowancePerSite)
                }
                onChange={(e) =>
                  setPolicyDraft((prev) => ({
                    ...prev,
                    multiSiteAllowancePerSite: e.target.value,
                  }))
                }
                onBlur={() =>
                  commitPolicyField('multiSiteAllowancePerSite', 0, 10000)
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
                className="w-full h-10 px-3 text-sm font-mono tabular-nums border border-slate-200 dark:border-slate-800 rounded-xl"
              />
            </div>

            <div>
              <label
                htmlFor="policy-high-bonus"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
              >
                High Performer Bonus (%)
              </label>
              <input
                id="policy-high-bonus"
                type="number"
                min={0}
                max={50}
                value={
                  policyDraft.bonusTierHighPct ??
                  String(policy.bonusTierHighPct)
                }
                onChange={(e) =>
                  setPolicyDraft((prev) => ({
                    ...prev,
                    bonusTierHighPct: e.target.value,
                  }))
                }
                onBlur={() => commitPolicyField('bonusTierHighPct', 0, 50)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
                className="w-full h-10 px-3 text-sm font-mono tabular-nums border border-slate-200 dark:border-slate-800 rounded-xl"
              />
            </div>

            <div>
              <label
                htmlFor="policy-mid-bonus"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
              >
                Meets Target Bonus (%)
              </label>
              <input
                id="policy-mid-bonus"
                type="number"
                min={0}
                max={50}
                value={
                  policyDraft.bonusTierMidPct ?? String(policy.bonusTierMidPct)
                }
                onChange={(e) =>
                  setPolicyDraft((prev) => ({
                    ...prev,
                    bonusTierMidPct: e.target.value,
                  }))
                }
                onBlur={() => commitPolicyField('bonusTierMidPct', 0, 50)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
                className="w-full h-10 px-3 text-sm font-mono tabular-nums border border-slate-200 dark:border-slate-800 rounded-xl"
              />
            </div>
          </div>
        </section>
      )}

      {/* Payroll Totals KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.03)] divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800/80">
        <div className="p-6">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Net Payroll Disbursement
          </p>
          <p
            data-testid="payroll-total-net"
            className="mt-2 text-[26px] font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums"
          >
            {formatCurrencyINR(totals.net)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Deductions: {formatCurrencyINR(totals.deductions)} (8% PF/PT)
          </p>
        </div>

        <div className="p-6">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Site Hours &amp; Overtime
          </p>
          <p className="mt-2 text-[26px] font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {totals.hours.toFixed(1)}h
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Includes {totals.overtime.toFixed(1)}h OT @ {policy.overtimeMultiplier}x
          </p>
        </div>

        <div className="p-6">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Site Pay + Mobility Allowance
          </p>
          <p className="mt-2 text-[26px] font-semibold text-blue-700 dark:text-blue-300 font-mono tabular-nums">
            {formatCurrencyINR(totals.sitePay + totals.allowance)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Site {formatCurrencyINR(totals.sitePay)} · Travel {formatCurrencyINR(totals.allowance)}
          </p>
        </div>

        <div className="p-6">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Performance Incentives
          </p>
          <p className="mt-2 text-[26px] font-semibold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
            {formatCurrencyINR(totals.bonus)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Weighted by closure rate, quality &amp; efficiency
          </p>
        </div>
      </div>

      {/* Staff Salary Register Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Staff Compensation &amp; Performance Breakdown
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Expand any employee row to audit, edit, or delete individual client-site GPS shifts.
            </p>
          </div>
          {(filter.fromDate || filter.toDate) && (
            <span className="text-xs font-mono text-blue-700 dark:text-blue-300 font-medium">
              Window: {filter.fromDate || 'Start'} → {filter.toDate || 'Latest'}
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/55 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3.5 px-6">Staff Member</th>
                <th className="py-3.5 px-4 text-right">Site Hrs</th>
                <th className="py-3.5 px-4 text-right">Perf. Index</th>
                <th className="py-3.5 px-4 text-right">Base + Site Pay</th>
                <th className="py-3.5 px-4 text-right">Allow. &amp; Bonus</th>
                <th className="py-3.5 px-4 text-right">Net Payable</th>
                <th className="py-3.5 px-6 text-right">Payslip</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    No staff payroll sheets match your current search filter.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((record) => {
                  const isExpanded = expandedStaffId === record.staff.id;
                  const tierColor =
                    record.performance.tier === 'High Performer'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : record.performance.tier === 'Meets Target'
                        ? 'text-blue-700 dark:text-blue-300'
                        : 'text-amber-700 dark:text-amber-400';

                  return (
                    <React.Fragment key={record.staff.id}>
                      <tr className="hover:bg-slate-50/60 dark:hover:bg-slate-800/60 transition-colors">
                        <td className="py-4 px-6">
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedStaffId(
                                  isExpanded ? null : record.staff.id
                                )
                              }
                              aria-label={`Toggle shift breakdown for ${record.staff.name}`}
                              className="p-1 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 rounded-md"
                            >
                              {isExpanded ? (
                                <ChevronUp className="w-4 h-4" />
                              ) : (
                                <ChevronDown className="w-4 h-4" />
                              )}
                            </button>
                            <StaffAvatar
                              src={record.staff.avatarUrl}
                              name={record.staff.name}
                              size="md"
                            />
                            <div>
                              <p className="font-semibold text-slate-900 dark:text-slate-100">
                                {record.staff.name}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {record.staff.designation} · {record.staff.department}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="py-4 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {record.totalSiteHours.toFixed(1)}h
                          </span>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {record.distinctSitesVisited} sites · {record.overtimeHours.toFixed(1)}h OT
                          </div>
                        </td>

                        <td className="py-4 px-4 text-right whitespace-nowrap">
                          <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                            {record.performance.performanceIndex}/100
                          </span>
                          <div className={`text-xs font-medium ${tierColor}`}>
                            {record.performance.tier} ({record.performance.bonusPct}%)
                          </div>
                        </td>

                        <td className="py-4 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          <span className="text-slate-900 dark:text-slate-100 font-medium">
                            {formatCurrencyINR(
                              record.baseSalary +
                                record.regularSitePay +
                                record.overtimePay
                            )}
                          </span>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            Base {formatCurrencyINR(record.baseSalary)}
                          </div>
                        </td>

                        <td className="py-4 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                            {formatCurrencyINR(
                              record.multiSiteAllowance + record.performanceBonus
                            )}
                          </span>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            Travel {formatCurrencyINR(record.multiSiteAllowance)}
                          </div>
                        </td>

                        <td className="py-4 px-4 text-right font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {formatCurrencyINR(record.netSalary)}
                        </td>

                        <td className="py-4 px-6 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedPayslipStaffId(record.staff.id)
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:border-blue-300 dark:hover:border-blue-400/50 hover:text-blue-700 dark:hover:text-blue-300 transition-colors"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            Payslip
                          </button>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-slate-50/70 dark:bg-slate-800/55">
                          <td colSpan={7} className="px-6 py-5">
                            <div className="space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <span className="font-semibold text-slate-800 dark:text-slate-200">
                                  GPS Shift Audit Log ({record.shiftLogs.length} shifts)
                                </span>
                                <span className="text-slate-500 dark:text-slate-400 font-mono">
                                  Tasks Completed: {record.performance.completedTasks}/{record.performance.totalTasks} · Quality Avg: {record.performance.avgQualityScore}/100 · Hourly Rate: {formatCurrencyINR(record.staff.hourlyRate)}/h
                                </span>
                              </div>

                              {record.shiftLogs.length === 0 ? (
                                <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                                  No GPS shifts recorded in the selected date window.
                                </p>
                              ) : (
                                <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden">
                                  <table className="w-full text-left border-collapse text-xs">
                                    <thead>
                                      <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200/70 text-slate-500 dark:text-slate-400">
                                        <th className="py-2.5 px-4">Date &amp; Time</th>
                                        <th className="py-2.5 px-4">Client Site</th>
                                        <th className="py-2.5 px-4">Notes</th>
                                        <th className="py-2.5 px-4 text-right">Hours</th>
                                        <th className="py-2.5 px-4 text-right">Adjust</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                                      {record.shiftLogs.map((log) => (
                                        <tr key={log.id}>
                                          <td className="py-2.5 px-4 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                            {log.workDate} · {log.checkInTime}–{log.checkOutTime}
                                          </td>
                                          <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                                            {log.clientName}
                                          </td>
                                          <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300 max-w-xs truncate">
                                            {log.notes}
                                          </td>
                                          <td className="py-2.5 px-4 text-right font-mono font-semibold text-slate-900 dark:text-slate-100">
                                            {log.hoursWorked.toFixed(1)}h
                                          </td>
                                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                            <div className="inline-flex items-center gap-1">
                                              <button
                                                type="button"
                                                onClick={() => setEditingLog(log)}
                                                aria-label={`Edit shift on ${log.workDate}`}
                                                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-300 hover:bg-blue-50 rounded-md"
                                              >
                                                <Pencil className="w-3.5 h-3.5" />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => setDeletingLog(log)}
                                                aria-label={`Delete shift on ${log.workDate}`}
                                                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-md"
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
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <PayslipModal
        record={selectedPayslipRecord}
        policy={policy}
        template={invoiceTemplate}
        onClose={() => setSelectedPayslipStaffId(null)}
      />

      <EditDutyLogModal
        log={editingLog}
        clients={clients}
        onClose={() => setEditingLog(null)}
        onSave={onEditDutyLog}
      />

      <ConfirmDeleteModal
        isOpen={Boolean(deletingLog)}
        title="Delete Shift From Payroll Sheet"
        entryLabel={
          deletingLog
            ? `${deletingLog.staffName} · ${deletingLog.clientName} (${deletingLog.workDate}, ${deletingLog.hoursWorked}h)`
            : ''
        }
        impactNote="Removing this GPS shift immediately reduces the staff member's site hours and recalculates their net salary and payslip."
        onCancel={() => setDeletingLog(null)}
        onConfirm={async () => {
          if (deletingLog) {
            await onDeleteDutyLog(deletingLog.id);
          }
        }}
      />
    </div>
  );
}
