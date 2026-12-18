import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Building2,
  CheckCircle2,
  Clock,
  Landmark,
  LogIn,
  MapPin,
  RefreshCw,
  Settings2,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AccountingTask,
  ClientInvoice,
  ClientSite,
  DashboardNotification,
  DutyLog,
  FinanceExpense,
  FinanceSummaryMetrics,
  NavSection,
  StaffMember,
  StaffPayrollRecord,
} from '../types';
import { formatCurrencyINR } from '../utils/calculations';
import {
  DateRangeFilter,
  DEFAULT_DATE_RANGE_FILTER,
  hasActiveDateOrSearch,
  isDateInRange,
  matchesSearch,
} from '../utils/filters';
import { ModuleFilterBar } from './ModuleFilterBar';
import { StaffAvatar } from './StaffAvatar';
import { useTheme } from '../context/ThemeContext';

interface OverviewViewProps {
  staff: StaffMember[];
  clients: ClientSite[];
  tasks: AccountingTask[];
  dutyLogs: DutyLog[];
  invoices: ClientInvoice[];
  expenses: FinanceExpense[];
  notifications: DashboardNotification[];
  payrollRecords: StaffPayrollRecord[];
  financeSummary: FinanceSummaryMetrics;
  monthKey: string;
  isSignedIn: boolean;
  onSignIn: () => void;
  onNavigate: (section: NavSection) => void;
  onOpenAssignModal: () => void;
  onQuickReallocate: (
    staffId: string,
    newClientId: string,
    status: StaffMember['status']
  ) => void;
  onMarkNotificationRead: (id: string) => void;
  onAdvanceTaskStatus: (taskId: string) => void;
}

export function OverviewView({
  staff,
  clients,
  tasks,
  dutyLogs,
  invoices,
  expenses,
  notifications,
  payrollRecords,
  financeSummary,
  monthKey,
  isSignedIn,
  onSignIn,
  onNavigate,
  onOpenAssignModal,
  onQuickReallocate,
  onMarkNotificationRead,
  onAdvanceTaskStatus,
}: OverviewViewProps) {
  const { theme } = useTheme();
  const [filter, setFilter] = useState<DateRangeFilter>(
    DEFAULT_DATE_RANGE_FILTER
  );

  const clientById = useMemo(() => {
    const map: Record<string, ClientSite> = {};
    for (const c of clients) map[c.id] = c;
    return map;
  }, [clients]);

  const filteredDutyLogs = useMemo(
    () =>
      dutyLogs.filter(
        (l) =>
          isDateInRange(l.workDate, filter.fromDate, filter.toDate) &&
          matchesSearch(filter.search, [l.staffName, l.clientName, l.notes, l.workDate])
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
            t.status,
          ])
      ),
    [tasks, filter]
  );

  const filteredInvoices = useMemo(
    () =>
      invoices.filter(
        (inv) =>
          isDateInRange(inv.issueDate, filter.fromDate, filter.toDate) &&
          matchesSearch(filter.search, [
            inv.invoiceNumber,
            inv.clientName,
            inv.workScope,
            inv.status,
          ])
      ),
    [invoices, filter]
  );

  const filteredExpenses = useMemo(
    () =>
      expenses.filter(
        (e) =>
          isDateInRange(e.expenseDate, filter.fromDate, filter.toDate) &&
          matchesSearch(filter.search, [e.title, e.staffName, e.clientName, e.category])
      ),
    [expenses, filter]
  );

  const filteredStaff = useMemo(
    () =>
      staff.filter((s) => {
        const site = clientById[s.currentSiteId];
        return matchesSearch(filter.search, [
          s.name,
          s.designation,
          s.department,
          site?.name,
          site?.siteCode,
        ]);
      }),
    [staff, clientById, filter.search]
  );

  const filteredNotifications = useMemo(
    () =>
      notifications.filter((n) =>
        matchesSearch(filter.search, [n.title, n.message, n.relatedSite])
      ),
    [notifications, filter.search]
  );

  const onSiteCount = filteredStaff.filter((s) => s.status === 'on-site').length;
  const totalSiteHours = filteredDutyLogs.reduce((sum, l) => sum + l.hoursWorked, 0);
  const completedTasksCount = filteredTasks.filter(
    (t) => t.status === 'completed'
  ).length;
  const reviewTasksCount = filteredTasks.filter((t) => t.status === 'review').length;
  const completionPct =
    filteredTasks.length > 0
      ? Math.round((completedTasksCount / filteredTasks.length) * 100)
      : 0;

  const totalNetPayroll = payrollRecords.reduce((sum, r) => sum + r.netSalary, 0);
  const overdueInvoices = filteredInvoices.filter((i) => i.status === 'overdue');
  const pendingExpenses = filteredExpenses.filter((e) => e.status === 'pending');

  const filteredBilledRevenue = filteredInvoices
    .filter((i) => i.status !== 'draft')
    .reduce((sum, i) => sum + i.subtotal, 0);
  const filteredCollected = filteredInvoices
    .filter((i) => i.status === 'paid')
    .reduce((sum, i) => sum + i.netReceivable, 0);

  const activeTasks = useMemo(
    () => filteredTasks.filter((t) => t.status !== 'completed').slice(0, 6),
    [filteredTasks]
  );

  const clientPulseChart = useMemo(
    () =>
      clients
        .filter((c) =>
          matchesSearch(filter.search, [c.name, c.siteCode, c.workCategory, c.city])
        )
        .map((c) => {
          const hrs = filteredDutyLogs
            .filter((l) => l.clientId === c.id)
            .reduce((s, l) => s + l.hoursWorked, 0);
          const rev = filteredInvoices
            .filter((i) => i.clientId === c.id && i.status !== 'draft')
            .reduce((s, i) => s + i.subtotal, 0);
          return {
            site: c.siteCode.replace('NXP-', ''),
            RevenueK: Math.round(rev / 1000),
            Hours: Number(hrs.toFixed(1)),
          };
        }),
    [clients, filteredDutyLogs, filteredInvoices, filter.search]
  );

  const statusText = (status: StaffMember['status']) => {
    if (status === 'on-site') return { label: 'On-Site', cls: 'text-emerald-700 dark:text-emerald-400' };
    if (status === 'in-transit')
      return { label: 'In Transit', cls: 'text-amber-700 dark:text-amber-400' };
    if (status === 'remote') return { label: 'Remote', cls: 'text-blue-700 dark:text-blue-300' };
    return { label: 'Off-Duty', cls: 'text-slate-500 dark:text-slate-400' };
  };

  const isFiltered = hasActiveDateOrSearch(filter);
  const totalFilteredActivity =
    filteredTasks.length + filteredDutyLogs.length + filteredInvoices.length;
  const totalAllActivity = tasks.length + dutyLogs.length + invoices.length;

  return (
    <div className="space-y-7">
      {/* Executive Welcome & Quick Workspace Shortcuts */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Practice Command Center
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Live multi-site field deployment, accounting deliverables, payroll, and firm financials for{' '}
            <span className="font-mono font-medium text-slate-700 dark:text-slate-300">{monthKey}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('gps')}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:border-slate-300 dark:hover:border-slate-700 transition-colors whitespace-nowrap shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
          >
            <MapPin className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            Dispatch &amp; GPS
          </button>
          <button
            type="button"
            onClick={() => onNavigate('payroll')}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:border-slate-300 dark:hover:border-slate-700 transition-colors whitespace-nowrap shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
          >
            <Wallet className="w-4 h-4 text-slate-600 dark:text-slate-300" />
            Payroll &amp; Slips
          </button>
          <button
            type="button"
            onClick={() => onNavigate('finance')}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:border-slate-300 dark:hover:border-slate-700 transition-colors whitespace-nowrap shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
          >
            <Landmark className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            Finance &amp; P&amp;L
          </button>
          <button
            type="button"
            onClick={onOpenAssignModal}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-xl hover:bg-blue-700 transition-colors whitespace-nowrap shadow-xs"
          >
            Assign Duty
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Ready-to-Use Quick Start Checklist when master data is not yet configured */}
      {(clients.length === 0 || staff.length === 0) && (
        <section
          data-testid="overview-quickstart"
          className="bg-white dark:bg-slate-900 border border-blue-200/80 dark:border-blue-400/30 shadow-[0_1px_3px_rgba(15,23,42,0.04)] rounded-2xl p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Workspace Ready — Complete Initial Practice Setup
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                All test data has been cleared. Add your real client sites and staff roster to begin live tracking, payroll, and accounting.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('setup')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors shrink-0"
            >
              <Settings2 className="w-3.5 h-3.5" />
              Open Practice Setup
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <LogIn className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  1. Cloud Sync Account
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isSignedIn
                    ? 'Connected to Firestore. All future records persist permanently.'
                    : 'Sign in with Google so every entry saves safely to Firestore.'}
                </p>
              </div>
              {isSignedIn ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="text-xs font-semibold text-blue-700 dark:text-blue-300 hover:underline shrink-0"
                >
                  Sign in
                </button>
              )}
            </div>

            <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  2. Register Client Sites
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {clients.length > 0
                    ? `${clients.length} client site${clients.length === 1 ? '' : 's'} configured.`
                    : 'Add client offices with GPS geofence coordinates.'}
                </p>
              </div>
              {clients.length > 0 ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('setup')}
                  className="text-xs font-semibold text-blue-700 dark:text-blue-300 hover:underline shrink-0"
                >
                  Add
                </button>
              )}
            </div>

            <div className="p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  3. Add Staff Roster
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {staff.length > 0
                    ? `${staff.length} staff member${staff.length === 1 ? '' : 's'} configured.`
                    : 'Add team members with monthly salary & hourly site rates.'}
                </p>
              </div>
              {staff.length > 0 ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('setup')}
                  className="text-xs font-semibold text-blue-700 dark:text-blue-300 hover:underline shrink-0"
                >
                  Add
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Universal Date Range & Search Filter Bar */}
      <ModuleFilterBar
        value={filter}
        onChange={setFilter}
        searchPlaceholder="Search staff, client sites, accounting duties, invoices, or alerts..."
        dateLabel="Activity Window"
        resultCount={totalFilteredActivity}
        totalCount={totalAllActivity}
        resultLabel="activity records"
        testIdPrefix="overview"
      />

      {/* Executive KPI Strip */}
      <section aria-label="Firm operational and financial summary">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_3px_rgba(15,23,42,0.03)] rounded-2xl divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800/80">
          <div className="p-6">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Active Field Staff
              </p>
              <MapPin className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            </div>
            <div className="mt-2.5 flex items-baseline gap-2">
              <span className="text-[26px] font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                {onSiteCount}/{filteredStaff.length}
              </span>
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                on-site
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {totalSiteHours.toFixed(1)}h verified across {filteredDutyLogs.length} shifts
            </p>
          </div>

          <div className="p-6">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Duty Completion
              </p>
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="mt-2.5 flex items-baseline gap-2">
              <span className="text-[26px] font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                {completionPct}%
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {completedTasksCount}/{filteredTasks.length}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              {reviewTasksCount} awaiting partner sign-off
            </p>
          </div>

          <div className="p-6">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {isFiltered ? 'Billed Revenue (Window)' : 'Billed Revenue (Month)'}
              </p>
              <BarChart3 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            </div>
            <div className="mt-2.5 flex items-baseline gap-2">
              <span className="text-[26px] font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                {formatCurrencyINR(
                  isFiltered ? filteredBilledRevenue : financeSummary.totalRevenueExclGst
                )}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Collected{' '}
              {formatCurrencyINR(
                isFiltered ? filteredCollected : financeSummary.totalCollected
              )}{' '}
              · {overdueInvoices.length} overdue
            </p>
          </div>

          <div className="p-6">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Monthly Payroll Run
              </p>
              <Wallet className="w-4 h-4 text-slate-600 dark:text-slate-300" />
            </div>
            <div className="mt-2.5 flex items-baseline gap-2">
              <span className="text-[26px] font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                {formatCurrencyINR(totalNetPayroll)}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              {pendingExpenses.length} expense claims pending approval
            </p>
          </div>
        </div>
      </section>

      {/* Main Content Split: Live Staff Site Deployment + Active Duties Queue */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-7 items-start">
        {/* Live Staff Site Deployment (7 cols) */}
        <section className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_3px_rgba(15,23,42,0.03)] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Live Field Deployment
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Quickly reassign any staff member to a different client location in real time.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('gps')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-200 whitespace-nowrap"
            >
              Open Live Map →
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {filteredStaff.length === 0 ? (
              <div className="px-6 py-10 text-center space-y-2">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {staff.length === 0
                    ? 'No staff members added yet.'
                    : 'No staff members match your current search filter.'}
                </p>
                {staff.length === 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('setup')}
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Add staff in Practice Setup →
                  </button>
                )}
              </div>
            ) : (
              filteredStaff.map((member) => {
                const currentSite = clientById[member.currentSiteId];
                const st = statusText(member.status);
                const memberHrs = filteredDutyLogs
                  .filter((l) => l.staffId === member.id)
                  .reduce((sum, l) => sum + l.hoursWorked, 0);

                return (
                  <div
                    key={member.id}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 hover:bg-slate-50/60 dark:hover:bg-slate-800/60 transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <StaffAvatar
                        name={member.name}
                        src={member.avatarUrl}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {member.name}
                          </p>
                          <span className="text-slate-300 dark:text-slate-600">·</span>
                          <span className={`text-xs font-medium ${st.cls}`}>
                            {st.label}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {member.designation} ·{' '}
                          <span className="font-mono text-slate-700 dark:text-slate-300">
                            {memberHrs.toFixed(1)}h
                          </span>{' '}
                          logged
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <label className="sr-only" htmlFor={`quick-site-${member.id}`}>
                        Reallocate {member.name} to client site
                      </label>
                      <select
                        id={`quick-site-${member.id}`}
                        value={member.currentSiteId}
                        onChange={(e) =>
                          onQuickReallocate(member.id, e.target.value, 'on-site')
                        }
                        className="h-9 px-3 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-50/80 dark:bg-slate-800/65 border border-slate-200 dark:border-slate-800 rounded-xl hover:border-slate-300 dark:hover:border-slate-700 focus:bg-white dark:focus:bg-slate-900 max-w-[220px]"
                      >
                        {clients.length === 0 ? (
                          <option value="">No client sites yet</option>
                        ) : (
                          <>
                            {!member.currentSiteId && (
                              <option value="">Select client site...</option>
                            )}
                            {clients.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name} ({c.siteCode})
                              </option>
                            ))}
                          </>
                        )}
                      </select>
                      <button
                        type="button"
                        title={`Refresh GPS check-in at ${currentSite?.name || 'site'}`}
                        onClick={() =>
                          onQuickReallocate(
                            member.id,
                            member.currentSiteId,
                            member.status === 'on-site' ? 'in-transit' : 'on-site'
                          )
                        }
                        className="p-2 text-slate-500 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl hover:border-blue-200 dark:hover:border-blue-400/40 transition-colors"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Active Duties Follow-up (5 cols) */}
        <section className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_3px_rgba(15,23,42,0.03)] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Active Duties Queue
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Advance deliverables directly or open the full task board to edit.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-200 whitespace-nowrap"
            >
              All Tasks →
            </button>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {activeTasks.length === 0 ? (
              <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                No open duties match this filter window.
              </div>
            ) : (
              activeTasks.map((task) => (
                <div
                  key={task.id}
                  className="px-6 py-4 space-y-2.5 hover:bg-slate-50/60 dark:hover:bg-slate-800/60 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                        {task.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {task.clientName} · {task.assigneeName} · Due{' '}
                        <span className="font-mono text-slate-700 dark:text-slate-300">{task.dueDate}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAdvanceTaskStatus(task.id)}
                      className="shrink-0 px-3 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50/80 hover:bg-blue-100/80 rounded-lg transition-colors"
                    >
                      {task.status === 'todo'
                        ? 'Start'
                        : task.status === 'in_progress'
                          ? 'Review'
                          : 'Complete'}
                    </button>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-600 rounded-full"
                        style={{ width: `${task.progress}%` }}
                      />
                    </div>
                    <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {task.progress}%
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Bottom Split: Client Billing vs Site Hours Pulse + Operational Alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-7 items-start">
        <section className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_3px_rgba(15,23,42,0.03)] rounded-2xl p-6">
          <div className="flex items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Client Billing vs. Field Hours
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Billed fees (₹ thousands) compared against GPS-verified site hours per engagement.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-200 whitespace-nowrap"
            >
              Full Analytics →
            </button>
          </div>

          <div className="h-64 w-full">
            {clientPulseChart.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4">
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                  No client engagement metrics yet
                </p>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                  Register client sites, log GPS shifts, and raise invoices to populate live charts.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={clientPulseChart}
                  margin={{ top: 8, right: 12, left: -8, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke={theme.chart.grid}
                    vertical={false}
                  />
                  <XAxis
                    dataKey="site"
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
                  <Bar
                    dataKey="RevenueK"
                    name="Billed (₹k)"
                    fill={theme.chart.primary}
                    radius={[6, 6, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="Hours"
                    name="Site Hours"
                    fill={theme.chart.secondary}
                    radius={[6, 6, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_3px_rgba(15,23,42,0.03)] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Recent Operations Feed
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Real-time GPS check-ins, revisions, and finance updates.
              </p>
            </div>
            <Clock className="w-4 h-4 text-slate-400 dark:text-slate-500" />
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 max-h-[300px] overflow-y-auto">
            {filteredNotifications.length === 0 ? (
              <div className="px-6 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                No matching notifications.
              </div>
            ) : (
              filteredNotifications.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  className={`px-6 py-3.5 flex items-start justify-between gap-3 ${
                    item.isRead ? 'bg-white dark:bg-slate-900' : 'bg-blue-50/35'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {item.title}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                      {item.message}
                    </p>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 font-mono">
                      {item.relatedSite} · {item.timestampLabel}
                    </p>
                  </div>
                  {!item.isRead && (
                    <button
                      type="button"
                      onClick={() => onMarkNotificationRead(item.id)}
                      className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-200 shrink-0"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
