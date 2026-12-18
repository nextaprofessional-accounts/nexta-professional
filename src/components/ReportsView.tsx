import { useMemo, useState } from 'react';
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
import { Download } from 'lucide-react';
import {
  AccountingTask,
  ClientProductivitySummary,
  ClientSite,
  DutyLog,
  PayrollPolicy,
  StaffMember,
  StaffPayrollRecord,
} from '../types';
import {
  calculateClientProductivity,
  calculateMonthlyPayroll,
  escapeCsvCell,
  formatCurrencyINR,
  generatePayrollCsv,
} from '../utils/calculations';
import {
  DateRangeFilter,
  DEFAULT_DATE_RANGE_FILTER,
  isDateInRange,
  matchesSearch,
} from '../utils/filters';
import { ModuleFilterBar } from './ModuleFilterBar';
import { useTheme } from '../context/ThemeContext';

interface ReportsViewProps {
  payrollRecords: StaffPayrollRecord[];
  clientProductivity: ClientProductivitySummary[];
  staff: StaffMember[];
  clients: ClientSite[];
  tasks: AccountingTask[];
  dutyLogs: DutyLog[];
  policy: PayrollPolicy;
}

export function ReportsView({
  payrollRecords,
  clientProductivity,
  staff,
  clients,
  tasks,
  dutyLogs,
  policy,
}: ReportsViewProps) {
  const { theme } = useTheme();
  const [downloadNotice, setDownloadNotice] = useState('');
  const [filter, setFilter] = useState<DateRangeFilter>(
    DEFAULT_DATE_RANGE_FILTER
  );

  const filteredDutyLogs = useMemo(
    () =>
      dutyLogs.filter(
        (l) =>
          isDateInRange(l.workDate, filter.fromDate, filter.toDate) &&
          matchesSearch(filter.search, [
            l.staffName,
            l.clientName,
            l.notes,
            l.workDate,
          ])
      ),
    [dutyLogs, filter]
  );

  const filteredTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          isDateInRange(t.dueDate, filter.fromDate, filter.toDate) &&
          matchesSearch(filter.search, [
            t.title,
            t.clientName,
            t.assigneeName,
            t.workType,
            t.dueDate,
          ])
      ),
    [tasks, filter]
  );

  const activePayrollRecords = useMemo(() => {
    const base =
      filter.fromDate || filter.toDate
        ? calculateMonthlyPayroll(staff, filteredDutyLogs, filteredTasks, policy)
        : payrollRecords;
    if (!filter.search.trim()) return base;
    return base.filter((r) =>
      matchesSearch(filter.search, [
        r.staff.name,
        r.staff.designation,
        r.staff.department,
        ...r.shiftLogs.map((l) => l.clientName),
      ])
    );
  }, [
    payrollRecords,
    staff,
    filteredDutyLogs,
    filteredTasks,
    policy,
    filter,
  ]);

  const activeClientProductivity = useMemo(() => {
    const base =
      filter.fromDate || filter.toDate || filter.search.trim()
        ? calculateClientProductivity(clients, filteredDutyLogs, filteredTasks)
        : clientProductivity;
    if (!filter.search.trim()) return base;
    return base.filter(
      (row) =>
        row.visitCount > 0 ||
        row.totalTasks > 0 ||
        matchesSearch(filter.search, [row.clientName, row.siteCode])
    );
  }, [
    clientProductivity,
    clients,
    filteredDutyLogs,
    filteredTasks,
    filter,
  ]);

  const hoursChartData = useMemo(
    () =>
      activePayrollRecords.map((r) => ({
        name: r.staff.name.split(' ')[0],
        Regular: r.regularHours,
        Overtime: r.overtimeHours,
        Performance: r.performance.performanceIndex,
      })),
    [activePayrollRecords]
  );

  const payrollMixData = useMemo(
    () =>
      activePayrollRecords.map((r) => ({
        name: r.staff.name.split(' ')[0],
        Base: r.baseSalary,
        SiteHours: r.regularSitePay + r.overtimePay,
        AllowancesAndBonus: r.multiSiteAllowance + r.performanceBonus,
      })),
    [activePayrollRecords]
  );

  const workTypeStats = useMemo(() => {
    const groups: Record<
      string,
      { total: number; completed: number; hours: number }
    > = {};
    for (const t of filteredTasks) {
      if (!groups[t.workType]) {
        groups[t.workType] = { total: 0, completed: 0, hours: 0 };
      }
      groups[t.workType].total += 1;
      if (t.status === 'completed') groups[t.workType].completed += 1;
      groups[t.workType].hours += t.loggedHours;
    }
    return Object.entries(groups).map(([workType, stats]) => ({
      workType,
      ...stats,
      completionPct: Math.round((stats.completed / stats.total) * 100),
    }));
  }, [filteredTasks]);

  const triggerDownload = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setDownloadNotice(`Downloaded ${filename}`);
  };

  const exportDutyLogsCsv = () => {
    const headers = [
      'Date',
      'Staff',
      'Client Site',
      'Check-In',
      'Check-Out',
      'Hours Worked',
      'GPS Verified',
      'Distance (m)',
      'Notes',
    ];
    const rows = filteredDutyLogs.map((l) => [
      l.workDate,
      l.staffName,
      l.clientName,
      l.checkInTime,
      l.checkOutTime,
      l.hoursWorked,
      l.geofenceVerified ? 'Yes' : 'Flagged',
      l.distanceMeters,
      l.notes,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map(escapeCsvCell).join(','))
      .join('\n');
    triggerDownload(`nexta-site-duty-logs-${policy.monthKey}.csv`, csv);
  };

  const exportTaskProductivityCsv = () => {
    const headers = [
      'Task Title',
      'Client',
      'Work Type',
      'Assignee',
      'Status',
      'Progress (%)',
      'Estimated Hours',
      'Logged Hours',
      'Quality Score',
      'Due Date',
    ];
    const rows = filteredTasks.map((t) => [
      t.title,
      t.clientName,
      t.workType,
      t.assigneeName,
      t.status,
      t.progress,
      t.estimatedHours,
      t.loggedHours,
      t.qualityScore,
      t.dueDate,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map(escapeCsvCell).join(','))
      .join('\n');
    triggerDownload(`nexta-task-productivity-${policy.monthKey}.csv`, csv);
  };

  const reportMetrics = useMemo(() => {
    const totalHours = activePayrollRecords.reduce(
      (sum, r) => sum + r.totalSiteHours,
      0
    );
    const totalOvertime = activePayrollRecords.reduce(
      (sum, r) => sum + r.overtimeHours,
      0
    );
    const avgPerformance =
      activePayrollRecords.length > 0
        ? Math.round(
            activePayrollRecords.reduce(
              (sum, r) => sum + r.performance.performanceIndex,
              0
            ) / activePayrollRecords.length
          )
        : 0;
    const completedTasks = filteredTasks.filter(
      (t) => t.status === 'completed'
    ).length;
    const taskCompletionPct =
      filteredTasks.length > 0
        ? Math.round((completedTasks / filteredTasks.length) * 100)
        : 0;
    const verifiedLogs = filteredDutyLogs.filter(
      (l) => l.geofenceVerified
    ).length;
    const gpsCompliancePct =
      filteredDutyLogs.length > 0
        ? Math.round((verifiedLogs / filteredDutyLogs.length) * 100)
        : 100;
    return {
      totalHours,
      totalOvertime,
      avgPerformance,
      completedTasks,
      taskCompletionPct,
      verifiedLogs,
      gpsCompliancePct,
    };
  }, [activePayrollRecords, filteredTasks, filteredDutyLogs]);

  return (
    <div className="space-y-7">
      {/* Executive Header & Automated Export Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Reports &amp; Productivity Analytics
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Audit-ready payroll registers, multi-site utilization analytics, and service-line closure rates for {policy.monthKey}.
          </p>
          {downloadNotice && (
            <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium mt-1">
              {downloadNotice}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={exportDutyLogsCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            GPS Logs CSV
          </button>
          <button
            type="button"
            onClick={exportTaskProductivityCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Task Report CSV
          </button>
          <button
            type="button"
            onClick={() =>
              triggerDownload(
                `nexta-payroll-register-${policy.monthKey}.csv`,
                generatePayrollCsv(activePayrollRecords, policy.monthKey)
              )
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-xl hover:bg-blue-700 transition-colors whitespace-nowrap shadow-xs"
          >
            <Download className="w-4 h-4" />
            Payroll Register CSV
          </button>
        </div>
      </div>

      {/* Universal Date Range & Search Filter Bar */}
      <ModuleFilterBar
        value={filter}
        onChange={setFilter}
        searchPlaceholder="Filter analytics by staff name, client site, or accounting service line..."
        dateLabel="Report Period"
        resultCount={filteredDutyLogs.length + filteredTasks.length}
        totalCount={dutyLogs.length + tasks.length}
        resultLabel="shifts & duties"
        testIdPrefix="reports"
      />

      {/* Productivity Summary KPI Strip */}
      <section aria-label="Productivity summary">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_3px_rgba(15,23,42,0.03)] rounded-2xl divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800/80">
          <div className="p-6">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Billable Hours
            </p>
            <p className="mt-2 text-[26px] font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {reportMetrics.totalHours.toFixed(1)}h
            </p>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Incl. {reportMetrics.totalOvertime.toFixed(1)}h overtime
            </p>
          </div>
          <div className="p-6">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Avg Performance Index
            </p>
            <p className="mt-2 text-[26px] font-semibold text-blue-700 dark:text-blue-300 font-mono tabular-nums">
              {reportMetrics.avgPerformance}
              <span className="text-sm font-normal text-slate-400 dark:text-slate-500">/100</span>
            </p>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Across {activePayrollRecords.length} active staff
            </p>
          </div>
          <div className="p-6">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Task Closure Rate
            </p>
            <p className="mt-2 text-[26px] font-semibold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
              {reportMetrics.taskCompletionPct}%
            </p>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {reportMetrics.completedTasks} of {filteredTasks.length} deliverables done
            </p>
          </div>
          <div className="p-6">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              GPS Geofence Compliance
            </p>
            <p className="mt-2 text-[26px] font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {reportMetrics.gpsCompliancePct}%
            </p>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {reportMetrics.verifiedLogs}/{filteredDutyLogs.length} check-ins verified
            </p>
          </div>
        </div>
      </section>

      {/* Two-Column Analytics Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-7">
        <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_3px_rgba(15,23,42,0.03)] rounded-2xl p-6">
          <div className="mb-5">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Billable Site Hours vs. Overtime by Staff
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Threshold set at {policy.overtimeThresholdHours} hrs/month across remote client locations.
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={hoursChartData}
                margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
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
                <YAxis tick={{ fontSize: 12, fill: theme.chart.axis }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: `1px solid ${theme.chart.tooltipBorder}`,
                    backgroundColor: theme.chart.tooltipBg,
                    color: theme.chart.tooltipText,
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="Regular"
                  stackId="a"
                  fill={theme.chart.primary}
                  radius={[0, 0, 0, 0]}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="Overtime"
                  stackId="a"
                  fill={theme.chart.warning}
                  radius={[6, 6, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_3px_rgba(15,23,42,0.03)] rounded-2xl p-6">
          <div className="mb-5">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Monthly Compensation Composition (INR)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Breakdown of Base Retainer, Site/OT Pay, and Multi-Site + Performance Incentives.
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={payrollMixData}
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
                  tickFormatter={(v) => `₹${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  formatter={(value) => formatCurrencyINR(Number(value))}
                  contentStyle={{
                    borderRadius: '12px',
                    border: `1px solid ${theme.chart.tooltipBorder}`,
                    backgroundColor: theme.chart.tooltipBg,
                    color: theme.chart.tooltipText,
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="Base"
                  name="Base Retainer"
                  stackId="p"
                  fill={theme.chart.secondary}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="SiteHours"
                  name="Site & OT Pay"
                  stackId="p"
                  fill={theme.chart.primary}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="AllowancesAndBonus"
                  name="Allowances & Bonus"
                  stackId="p"
                  fill={theme.chart.positive}
                  radius={[6, 6, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Client Site Utilization & Accounting Work-Type Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-7 items-start">
        <section className="xl:col-span-2 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_3px_rgba(15,23,42,0.03)] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Client Site Utilization &amp; Completion Ledger
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Aggregated site visits, billable hours, and task closure rates per client location.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/55 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3.5 px-6">Client Location</th>
                  <th className="py-3.5 px-4 text-right">Site Visits</th>
                  <th className="py-3.5 px-4 text-right">Billable Hrs</th>
                  <th className="py-3.5 px-4 text-right">Tasks Done</th>
                  <th className="py-3.5 px-6 text-right">Completion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {activeClientProductivity.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                    >
                      No client utilization records match the selected date range or search query.
                    </td>
                  </tr>
                ) : (
                  activeClientProductivity.map((row) => (
                    <tr
                      key={row.clientId}
                      className="hover:bg-slate-50/60 dark:hover:bg-slate-800/60 transition-colors"
                    >
                      <td className="py-4 px-6">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {row.clientName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                          {row.siteCode} · {row.assignedStaffCount} staff assigned
                        </p>
                      </td>
                      <td className="py-4 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {row.visitCount}
                      </td>
                      <td className="py-4 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {row.totalHours.toFixed(1)}h
                      </td>
                      <td className="py-4 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {row.completedTasks}/{row.totalTasks}
                      </td>
                      <td className="py-4 px-6 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                        {row.completionRatePct}%
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_3px_rgba(15,23,42,0.03)] rounded-2xl p-6 space-y-5">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Accounting Practice Mix
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Completion progress grouped by service line.
            </p>
          </div>
          {workTypeStats.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4 text-center">
              No tasks found in this date window.
            </p>
          ) : (
            <div className="space-y-4">
              {workTypeStats.map((item) => (
                <div key={item.workType} className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {item.workType}
                    </span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {item.completed}/{item.total} ({item.hours.toFixed(1)}h)
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-600 rounded-full"
                      style={{ width: `${item.completionPct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
