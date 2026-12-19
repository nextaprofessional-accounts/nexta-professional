import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  CheckSquare,
  Landmark,
  KeyRound,
  LayoutDashboard,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  Trash2,
  UserCog,
  Wallet,
  X,
} from 'lucide-react';
import { NavSection } from './types';
import { useNextaWorkspace } from './hooks/useNextaWorkspace';
import {
  ADMIN_EMAIL,
  canAccessNav,
  formatLoginIdentifier,
  getFirstAllowedNav,
  ROLE_LABELS,
} from './utils/accessControl';
import {
  calculateClientProductivity,
  calculateMonthlyPayroll,
} from './utils/calculations';
import { calculateFinanceSummary } from './utils/finance';
import { OverviewView } from './components/OverviewView';
import { TasksView } from './components/TasksView';
import { GpsTrackingView } from './components/GpsTrackingView';
import { PayrollView } from './components/PayrollView';
import { FinanceView } from './components/FinanceView';
import { ReportsView } from './components/ReportsView';
import { PracticeSetupView } from './components/PracticeSetupView';
import { UserAccessPanel } from './components/UserAccessPanel';
import { ComplianceConfigPanel } from './components/finance/ComplianceConfigPanel';
import { AssignTaskModal } from './components/AssignTaskModal';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { CommandSearchModal } from './components/CommandSearchModal';
import { LoginScreen } from './components/LoginScreen';
import { ThemeSwitcher } from './components/ThemeSwitcher';
import { ToastBar } from './components/ToastBar';

interface NavItemConfig {
  id: NavSection;
  label: string;
  breadcrumb: string;
  group: 'operations' | 'finance';
  icon: typeof LayoutDashboard;
}

const NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'overview',
    label: 'Overview',
    breadcrumb: 'Executive Practice Overview',
    group: 'operations',
    icon: LayoutDashboard,
  },
  {
    id: 'tasks',
    label: 'Tasks & Duties',
    breadcrumb: 'Duty & Task Follow-Up',
    group: 'operations',
    icon: CheckSquare,
  },
  {
    id: 'gps',
    label: 'Live GPS & Sites',
    breadcrumb: 'Multi-Site GPS Dispatch',
    group: 'operations',
    icon: MapPin,
  },
  {
    id: 'payroll',
    label: 'Payroll & Perf',
    breadcrumb: 'Monthly Salary & Performance',
    group: 'finance',
    icon: Wallet,
  },
  {
    id: 'finance',
    label: 'Billing & Accounts',
    breadcrumb: 'Billing, Ledgers & Tax Setup',
    group: 'finance',
    icon: Landmark,
  },
  {
    id: 'compliance',
    label: 'Tax & Compliance',
    breadcrumb: 'GST, TDS & Compliance Settings',
    group: 'finance',
    icon: ShieldCheck,
  },
  {
    id: 'reports',
    label: 'Reports',
    breadcrumb: 'Reports & Analytics',
    group: 'finance',
    icon: BarChart3,
  },
  {
    id: 'setup',
    label: 'Practice Setup',
    breadcrumb: 'Clients, Staff & Tax Settings',
    group: 'operations',
    icon: Settings2,
  },
  {
    id: 'access',
    label: 'User Access',
    breadcrumb: 'User Access & Module Permissions',
    group: 'operations',
    icon: UserCog,
  },
];

function NextaBrandMark() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="28" height="28" rx="8" fill="var(--app-brand-mark)" />
      <path
        d="M8 20V8L15.2 17.5L20 8V20"
        stroke="white"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function App() {
  const [activeNav, setActiveNav] = useState<NavSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const workspace = useNextaWorkspace();

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 3500);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () =>
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Redirect cleanly whenever current module is disabled for this user
  useEffect(() => {
    if (!workspace.effectiveAccess.active) return;
    if (!canAccessNav(activeNav, workspace.effectiveAccess)) {
      setActiveNav(getFirstAllowedNav(workspace.effectiveAccess));
    }
  }, [activeNav, workspace.effectiveAccess]);

  const payrollRecords = useMemo(
    () =>
      calculateMonthlyPayroll(
        workspace.staff,
        workspace.dutyLogs,
        workspace.tasks,
        workspace.payrollPolicy
      ),
    [
      workspace.staff,
      workspace.dutyLogs,
      workspace.tasks,
      workspace.payrollPolicy,
    ]
  );

  const clientProductivity = useMemo(
    () =>
      calculateClientProductivity(
        workspace.clients,
        workspace.dutyLogs,
        workspace.tasks
      ),
    [workspace.clients, workspace.dutyLogs, workspace.tasks]
  );

  const financeSummary = useMemo(
    () =>
      calculateFinanceSummary(
        workspace.invoices,
        workspace.expenses,
        payrollRecords
      ),
    [workspace.invoices, workspace.expenses, payrollRecords]
  );

  const unreadCount = workspace.notifications.filter((n) => !n.isRead).length;
  const openTasksCount = workspace.tasks.filter(
    (t) => t.status !== 'completed'
  ).length;
  const overdueInvoicesCount = workspace.invoices.filter(
    (i) => i.status === 'overdue'
  ).length;

  const activeNavMeta =
    NAV_ITEMS.find((i) => i.id === activeNav) || NAV_ITEMS[0];

  const handleAdvanceTaskStatus = async (taskId: string) => {
    const task = workspace.tasks.find((t) => t.id === taskId);
    if (!task) return;
    if (task.status === 'todo') {
      await workspace.updateTaskProgress(taskId, {
        status: 'in_progress',
        progress: 40,
      });
      showToast(`Started "${task.title}"`);
    } else if (task.status === 'in_progress') {
      await workspace.updateTaskProgress(taskId, {
        status: 'review',
        progress: 90,
      });
      showToast(`Submitted "${task.title}" for partner review`);
    } else {
      await workspace.updateTaskProgress(taskId, {
        status: 'completed',
        progress: 100,
      });
      showToast(`Marked "${task.title}" completed`);
    }
  };

  const navCountFor = (id: NavSection): number | null => {
    if (id === 'tasks' && openTasksCount > 0) return openTasksCount;
    if (id === 'finance' && overdueInvoicesCount > 0)
      return overdueInvoicesCount;
    return null;
  };

  const renderNavGroup = (
    title: string,
    group: 'operations' | 'finance',
    closeMobile?: () => void
  ) => {
    const items = NAV_ITEMS.filter(
      (item) =>
        item.group === group &&
        canAccessNav(item.id, workspace.effectiveAccess)
    );
    if (items.length === 0) return null;
    return (
      <div className="space-y-1">
        <p
          className="px-3.5 pt-3 pb-1 text-[11px] font-semibold tracking-wider uppercase"
          style={{ color: 'var(--app-sidebar-muted)', opacity: 0.78 }}
        >
          {title}
        </p>
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.id;
          const badgeCount = navCountFor(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveNav(item.id);
                closeMobile?.();
              }}
              aria-current={active ? 'page' : undefined}
              style={
                active
                  ? {
                      backgroundColor: 'var(--app-sidebar-active-bg)',
                      color: 'var(--app-sidebar-active-text)',
                    }
                  : { color: 'var(--app-sidebar-muted)' }
              }
              className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 text-sm rounded-xl transition-colors whitespace-nowrap ${
                active
                  ? 'font-semibold'
                  : 'font-medium hover:bg-white/8 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className="w-4 h-4 shrink-0"
                  style={{
                    color: active
                      ? 'var(--app-sidebar-active-icon)'
                      : 'var(--app-sidebar-muted)',
                  }}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {badgeCount !== null && (
                <span
                  className="text-xs font-mono tabular-nums font-semibold"
                  style={{
                    color: active
                      ? 'var(--app-sidebar-active-text)'
                      : item.id === 'finance'
                        ? '#fbbf24'
                        : 'var(--app-sidebar-muted)',
                  }}
                >
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  };

  if (!workspace.authReady) {
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center bg-[var(--app-canvas)] text-slate-600 dark:text-slate-300 gap-3">
        <NextaBrandMark />
        <p className="text-sm font-medium">Loading Nexta Professional...</p>
      </div>
    );
  }

  if (!workspace.user) {
    return (
      <LoginScreen
        authError={workspace.authError}
        onClearError={workspace.clearAuthError}
        onSignInWithCredentials={workspace.signInWithCredentials}
        onSendPasswordReset={workspace.sendPasswordReset}
        onSignInWithGoogle={workspace.signInWithGoogle}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[var(--app-canvas)] text-slate-800 dark:text-slate-100 flex flex-col transition-colors duration-200">
      {/* Mandatory Google Maps Platform Demo Quota Notice */}
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 dark:bg-amber-950/90 border-b border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-100 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 dark:text-amber-200 hover:opacity-80"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <div className="flex flex-1 min-h-0">
        {/* Executive Themed Sidebar */}
        <aside
          className="hidden lg:flex lg:flex-col lg:w-64 lg:sticky lg:top-0 lg:h-screen border-r shrink-0 transition-colors duration-200"
          style={{
            backgroundColor: 'var(--app-sidebar-bg)',
            color: 'var(--app-sidebar-text)',
            borderColor: 'var(--app-sidebar-border)',
          }}
        >
          <div
            className="h-[68px] px-5 flex items-center gap-3 border-b"
            style={{ borderColor: 'var(--app-sidebar-border)' }}
          >
            <NextaBrandMark />
            <div className="min-w-0">
              <span
                className="block text-[15px] font-bold tracking-tight whitespace-nowrap font-display"
                style={{ color: 'var(--app-sidebar-text)' }}
              >
                Nexta Professional
              </span>
              <span
                className="block text-[11px] truncate"
                style={{ color: 'var(--app-sidebar-muted)' }}
              >
                CA Practice &amp; Finance Suite
              </span>
            </div>
          </div>

          <div className="px-3.5 pt-4 pb-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              style={{
                backgroundColor: 'var(--app-sidebar-surface)',
                borderColor: 'var(--app-sidebar-border)',
                color: 'var(--app-sidebar-muted)',
              }}
              className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs hover:text-white border rounded-xl transition-colors"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="w-3.5 h-3.5 shrink-0 opacity-80" />
                <span>Quick jump...</span>
              </span>
              <span className="text-[10px] font-mono opacity-75 shrink-0">
                ⌘K
              </span>
            </button>
          </div>

          <nav
            aria-label="Primary navigation"
            className="flex-1 px-3.5 py-2 space-y-4 overflow-y-auto"
          >
            {renderNavGroup('Practice Operations', 'operations')}
            {renderNavGroup('Finance & Advisory', 'finance')}
          </nav>

          {/* Compact Workspace Theme Switcher */}
          <ThemeSwitcher
            variant="sidebar"
            onSelectTheme={(_, name) => showToast(`Switched theme to ${name}`)}
          />

          {/* Firebase Auth & Cloud Sync Panel */}
          <div
            className="p-4 border-t space-y-2.5"
            style={{
              borderColor: 'var(--app-sidebar-border)',
              backgroundColor: 'var(--app-sidebar-surface)',
            }}
          >
            {workspace.user ? (
              <div className="space-y-2">
                <div className="min-w-0">
                  <p
                    className="text-xs font-semibold truncate"
                    style={{ color: 'var(--app-sidebar-text)' }}
                  >
                    {workspace.user.displayName || 'Nexta Partner'}
                  </p>
                  <p
                    className="text-[11px] truncate"
                    style={{ color: 'var(--app-sidebar-muted)' }}
                  >
                    {formatLoginIdentifier(workspace.user.email || '')}
                  </p>
                </div>
                <div className="flex items-center justify-between text-[11px] gap-2">
                  <span className="text-emerald-300 font-medium truncate">
                    {workspace.effectiveAccess.isPendingApproval
                      ? 'Pending Approval'
                      : workspace.effectiveAccess.isSuspended
                        ? 'Access Suspended'
                        : workspace.syncingCloud
                          ? 'Syncing...'
                          : `${ROLE_LABELS[workspace.effectiveAccess.role]} · Live`}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {workspace.hasPasswordProvider && (
                      <button
                        type="button"
                        onClick={() => setPasswordModalOpen(true)}
                        title="Change password"
                        aria-label="Change password"
                        style={{ color: 'var(--app-sidebar-muted)' }}
                        className="inline-flex items-center gap-1 hover:text-white font-medium transition-colors"
                      >
                        <KeyRound className="w-3 h-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={workspace.logout}
                      style={{ color: 'var(--app-sidebar-muted)' }}
                      className="inline-flex items-center gap-1 hover:text-white font-medium transition-colors"
                    >
                      <LogOut className="w-3 h-3" />
                      Sign out
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <p
                  className="text-xs font-semibold"
                  style={{ color: 'var(--app-sidebar-text)' }}
                >
                  Team Cloud Sync
                </p>
                <p
                  className="text-[11px] leading-relaxed"
                  style={{ color: 'var(--app-sidebar-muted)' }}
                >
                  Sign in with Google to save tasks, GPS logs, payroll, and ledgers live.
                </p>
                {workspace.authError && (
                  <p className="text-[11px] text-red-300">
                    {workspace.authError}
                  </p>
                )}
                <button
                  type="button"
                  onClick={workspace.signInWithGoogle}
                  className="w-full py-2 px-3 text-xs font-medium text-white bg-white/10 hover:bg-white/16 border border-white/15 rounded-xl transition-colors inline-flex items-center justify-center gap-1.5"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Sign in with Google
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* Mobile Slide-Over Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-slate-950/55 backdrop-blur-[1px]"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <aside
              className="relative w-72 max-w-[84vw] h-full flex flex-col border-r z-10 shadow-xl"
              style={{
                backgroundColor: 'var(--app-sidebar-bg)',
                color: 'var(--app-sidebar-text)',
                borderColor: 'var(--app-sidebar-border)',
              }}
            >
              <div
                className="h-16 px-5 flex items-center justify-between border-b"
                style={{ borderColor: 'var(--app-sidebar-border)' }}
              >
                <div className="flex items-center gap-2.5">
                  <NextaBrandMark />
                  <span
                    className="text-sm font-bold font-display"
                    style={{ color: 'var(--app-sidebar-text)' }}
                  >
                    Nexta Professional
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  style={{ color: 'var(--app-sidebar-muted)' }}
                  className="p-2 hover:text-white rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav
                aria-label="Mobile navigation"
                className="flex-1 p-3.5 space-y-4 overflow-y-auto"
              >
                {renderNavGroup('Practice Operations', 'operations', () =>
                  setMobileMenuOpen(false)
                )}
                {renderNavGroup('Finance & Advisory', 'finance', () =>
                  setMobileMenuOpen(false)
                )}
              </nav>
              <ThemeSwitcher
                variant="sidebar"
                onSelectTheme={(_, name) => showToast(`Switched theme to ${name}`)}
              />
            </aside>
          </div>
        )}

        {/* Main Workspace Viewport */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Clean Top Bar: Breadcrumb Left — Search, Notifications & 1 Primary Action Right */}
          <header
            className="h-[68px] backdrop-blur-xs border-b border-slate-200/80 dark:border-slate-800 px-5 sm:px-7 lg:px-9 flex items-center justify-between gap-4 sticky top-0 z-30 transition-colors duration-200"
            style={{ backgroundColor: 'var(--app-header-bg)' }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 -ml-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-lg"
              >
                <Menu className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-2 text-sm min-w-0 truncate">
                <span className="text-slate-400 dark:text-slate-500 hidden sm:inline whitespace-nowrap">
                  Nexta Professional
                </span>
                <span
                  className="text-slate-300 dark:text-slate-700 hidden sm:inline"
                  aria-hidden="true"
                >
                  /
                </span>
                <h1 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                  <span className="sm:hidden">{activeNavMeta.label}</span>
                  <span className="hidden sm:inline">
                    {activeNavMeta.breadcrumb}
                  </span>
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0 relative">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Open quick search"
                className="lg:hidden p-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
              >
                <Search className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setNotificationsOpen((v) => !v)}
                aria-label={`Open notifications (${unreadCount} unread)`}
                aria-expanded={notificationsOpen}
                className="relative p-2.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span
                    data-testid="unread-notif-count"
                    className="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 text-[10px] font-mono font-semibold bg-blue-600 text-white rounded-full flex items-center justify-center"
                  >
                    {unreadCount}
                  </span>
                )}
              </button>

              {canAccessNav('tasks', workspace.effectiveAccess) && (
                <button
                  type="button"
                  onClick={() => setAssignModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-xl hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 shadow-xs"
                >
                  <Plus className="w-4 h-4" />
                  Assign Duty
                </button>
              )}

              {/* Notifications Popover */}
              {notificationsOpen && (
                <div
                  role="region"
                  aria-label="Notifications panel"
                  className="absolute right-0 top-12 w-80 sm:w-96 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl z-40 overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Live Practice Alerts
                    </span>
                    <button
                      type="button"
                      onClick={() => workspace.markAllNotificationsRead()}
                      className="text-xs font-medium text-blue-700 dark:text-blue-300 hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {workspace.notifications.map((n) => (
                      <div
                        key={n.id}
                        className={`px-4 py-3 text-xs space-y-1 ${
                          n.isRead
                            ? 'bg-white dark:bg-slate-900'
                            : 'bg-blue-50/40 dark:bg-blue-50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {n.title}
                          </span>
                          <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                            {n.timestampLabel}
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                          {n.message}
                        </p>
                        {!n.isRead && (
                          <button
                            type="button"
                            onClick={() => workspace.markNotificationRead(n.id)}
                            className="text-[11px] font-medium text-blue-700 dark:text-blue-300 hover:underline"
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </header>

          {/* Main Active View Content */}
          <main className="flex-1 p-5 sm:p-7 lg:p-9 max-w-[1440px] w-full mx-auto">
            {workspace.user && !workspace.effectiveAccess.active ? (
              <div className="max-w-lg mx-auto my-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center shadow-xs space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 flex items-center justify-center mx-auto">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                {workspace.effectiveAccess.isPendingApproval ? (
                  <>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                      Access Pending Approval
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      You signed in as{' '}
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {workspace.user.email}
                      </span>
                      . Ask your administrator ({ADMIN_EMAIL}) to enable your account and select your modules under{' '}
                      <span className="font-semibold">User Access</span>.
                    </p>
                  </>
                ) : workspace.effectiveAccess.isSuspended ? (
                  <>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                      Account Access Disabled
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      Access for{' '}
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {workspace.user.email}
                      </span>{' '}
                      is currently turned off. Contact your administrator ({ADMIN_EMAIL}) to restore your permissions.
                    </p>
                  </>
                ) : (
                  <>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                      Checking your access permissions...
                    </h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      Please wait a moment while we verify your modules.
                    </p>
                  </>
                )}
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={workspace.logout}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    Sign out
                  </button>
                </div>
              </div>
            ) : (
              <>
            {workspace.user && workspace.effectiveAccess.isAdmin && workspace.legacySeedCount > 0 && (
              <div className="mb-6 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/80 rounded-2xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs sm:text-sm text-amber-950 dark:text-amber-100">
                  <span className="font-semibold">
                    {workspace.legacySeedCount} legacy sample records
                  </span>{' '}
                  from earlier setup are still stored in Firestore. Remove them cleanly without touching any of your real entries.
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    const { removedCount } = await workspace.purgeLegacyTestData();
                    showToast(
                      `Removed ${removedCount} legacy sample records. Database is clean and ready.`
                    );
                  }}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-xl transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove Legacy Test Data
                </button>
              </div>
            )}

            {activeNav === 'overview' && canAccessNav('overview', workspace.effectiveAccess) && (
              <OverviewView
                staff={workspace.staff}
                clients={workspace.clients}
                tasks={workspace.tasks}
                dutyLogs={workspace.dutyLogs}
                invoices={workspace.invoices}
                expenses={workspace.expenses}
                notifications={workspace.notifications}
                payrollRecords={payrollRecords}
                financeSummary={financeSummary}
                monthKey={workspace.payrollPolicy.monthKey}
                isSignedIn={Boolean(workspace.user)}
                onSignIn={workspace.signInWithGoogle}
                onNavigate={setActiveNav}
                onOpenAssignModal={() => setAssignModalOpen(true)}
                onQuickReallocate={async (staffId, clientId, status) => {
                  await workspace.reallocateStaffSite(staffId, clientId, status);
                  const s = workspace.staff.find((m) => m.id === staffId);
                  const c = workspace.clients.find((cl) => cl.id === clientId);
                  showToast(
                    `Reallocated ${s?.name || 'staff'} to ${c?.name || 'client site'}`
                  );
                }}
                onMarkNotificationRead={workspace.markNotificationRead}
                onAdvanceTaskStatus={handleAdvanceTaskStatus}
              />
            )}

            {activeNav === 'tasks' && canAccessNav('tasks', workspace.effectiveAccess) && (
              <TasksView
                tasks={workspace.tasks}
                staff={workspace.staff}
                clients={workspace.clients}
                onOpenAssignModal={() => setAssignModalOpen(true)}
                onUpdateTaskProgress={async (id, updates) => {
                  await workspace.updateTaskProgress(id, updates);
                  if (updates.status === 'completed') {
                    showToast('Duty marked completed and synced to performance index');
                  }
                }}
                onReassignTask={async (taskId, assigneeId, clientId) => {
                  await workspace.reassignTask(taskId, assigneeId, clientId);
                  showToast('Duty assignment updated');
                }}
                onEditTask={async (taskId, input) => {
                  await workspace.editTask(taskId, input);
                  showToast('Accounting duty updated');
                }}
                onDeleteTask={async (taskId) => {
                  await workspace.deleteTask(taskId);
                  showToast('Accounting duty deleted');
                }}
              />
            )}

            {activeNav === 'gps' && canAccessNav('gps', workspace.effectiveAccess) && (
              <GpsTrackingView
                staff={workspace.staff}
                clients={workspace.clients}
                dutyLogs={workspace.dutyLogs}
                onLogGpsShift={async (input) => {
                  await workspace.logGpsShift(input);
                  showToast('GPS shift logged and synced to payroll hours');
                }}
                onReallocateStaffSite={async (staffId, clientId, status) => {
                  await workspace.reallocateStaffSite(staffId, clientId, status);
                  showToast('Staff site schedule updated');
                }}
                onEditDutyLog={async (logId, input) => {
                  await workspace.editDutyLog(logId, input);
                  showToast('GPS shift updated and payroll recalculated');
                }}
                onDeleteDutyLog={async (logId) => {
                  await workspace.deleteDutyLog(logId);
                  showToast('GPS shift deleted and payroll recalculated');
                }}
              />
            )}

            {activeNav === 'payroll' && canAccessNav('payroll', workspace.effectiveAccess) && (
              <PayrollView
                records={payrollRecords}
                staff={workspace.staff}
                clients={workspace.clients}
                dutyLogs={workspace.dutyLogs}
                tasks={workspace.tasks}
                policy={workspace.payrollPolicy}
                invoiceTemplate={workspace.invoiceTemplate}
                onUpdatePolicy={workspace.updatePayrollPolicy}
                onEditDutyLog={async (logId, input) => {
                  await workspace.editDutyLog(logId, input);
                  showToast('Shift hours updated and salary recalculated');
                }}
                onDeleteDutyLog={async (logId) => {
                  await workspace.deleteDutyLog(logId);
                  showToast('Shift deleted and salary recalculated');
                }}
              />
            )}

            {activeNav === 'finance' && canAccessNav('finance', workspace.effectiveAccess) && (
              <FinanceView
                clients={workspace.clients}
                staff={workspace.staff}
                dutyLogs={workspace.dutyLogs}
                payrollRecords={payrollRecords}
                policy={workspace.payrollPolicy}
                invoices={workspace.invoices}
                expenses={workspace.expenses}
                journalEntries={workspace.journalEntries}
                bankTransactions={workspace.bankTransactions}
                clientBudgets={workspace.clientBudgets}
                invoiceTemplate={workspace.invoiceTemplate}
                complianceConfig={workspace.complianceConfig}
                onSaveComplianceConfig={async (next) => {
                  await workspace.saveComplianceConfig(next);
                  showToast('Tax & compliance settings saved');
                }}
                onResetComplianceConfig={async () => {
                  await workspace.resetComplianceConfig();
                  showToast('Tax & compliance settings reset to defaults');
                }}
                onSaveInvoiceTemplate={async (draft) => {
                  await workspace.saveInvoiceTemplate(draft);
                  showToast('Invoice template & company branding saved');
                }}
                onResetInvoiceTemplate={async () => {
                  await workspace.resetInvoiceTemplate();
                  showToast('Invoice template reset to defaults');
                }}
                onCreateInvoice={async (input) => {
                  await workspace.createInvoice(input);
                  showToast(
                    workspace.complianceConfig.gstEnabled
                      ? 'GST invoice generated and posted to Receivables ledger'
                      : 'Bill generated and posted to Receivables ledger'
                  );
                }}
                onEditInvoice={async (id, input) => {
                  await workspace.editInvoice(id, input);
                  showToast(
                    workspace.complianceConfig.gstEnabled
                      ? 'Bill revised and GST/Receivables ledger updated'
                      : 'Bill revised and Receivables ledger updated'
                  );
                }}
                onDeleteInvoice={async (id) => {
                  await workspace.deleteInvoice(id);
                  showToast('Invoice deleted from AR & P&L books');
                }}
                onUpdateInvoiceStatus={async (id, status) => {
                  await workspace.updateInvoiceStatus(id, status);
                  showToast(
                    status === 'paid'
                      ? 'Payment recorded and credited to HDFC Current A/c'
                      : `Invoice status updated to ${status}`
                  );
                }}
                onAddExpense={async (input) => {
                  await workspace.addExpense(input);
                  showToast('Expense claim submitted for approval');
                }}
                onEditExpense={async (id, input) => {
                  await workspace.editExpense(id, input);
                  showToast('Expense entry revised');
                }}
                onDeleteExpense={async (id) => {
                  await workspace.deleteExpense(id);
                  showToast('Expense entry deleted');
                }}
                onUpdateExpenseStatus={async (id, status) => {
                  await workspace.updateExpenseStatus(id, status);
                  showToast(`Expense claim marked ${status}`);
                }}
                onPostJournalEntry={async (input) => {
                  await workspace.postJournalEntry(input);
                  showToast('Double-entry journal voucher posted');
                }}
                onEditJournalEntry={async (id, input) => {
                  await workspace.editJournalEntry(id, input);
                  showToast('Journal voucher updated and Trial Balance synced');
                }}
                onDeleteJournalEntry={async (id) => {
                  await workspace.deleteJournalEntry(id);
                  showToast('Manual journal voucher deleted');
                }}
                onReverseJournalEntry={async (id) => {
                  await workspace.reverseJournalEntry(id);
                  showToast('Journal voucher reversed');
                }}
                onRecordBankTransaction={async (input) => {
                  await workspace.recordBankTransaction(input);
                  showToast('Bank transaction recorded');
                }}
                onEditBankTransaction={async (id, input) => {
                  await workspace.editBankTransaction(id, input);
                  showToast('Bank entry revised and balances recalculated');
                }}
                onDeleteBankTransaction={async (id) => {
                  await workspace.deleteBankTransaction(id);
                  showToast('Bank entry deleted');
                }}
                onReconcileBankTransaction={async (id) => {
                  await workspace.reconcileBankTransaction(id);
                  showToast('Bank statement entry reconciled');
                }}
                onUpdateClientBudget={workspace.updateClientBudget}
              />
            )}

            {activeNav === 'compliance' && canAccessNav('compliance', workspace.effectiveAccess) && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div>
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                      Tax &amp; Compliance
                    </h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                      Turn GST, TDS, and compliance filings completely on or off across billing, invoices, and reports.
                    </p>
                  </div>
                  <div className="grid grid-cols-3 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl divide-x divide-slate-100 dark:divide-slate-800/80 text-xs shrink-0">
                    <div className="px-4 py-2.5">
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        GST
                      </span>
                      <span
                        data-testid="status-gst-summary"
                        className={`font-semibold ${
                          workspace.complianceConfig.gstEnabled
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {workspace.complianceConfig.gstEnabled ? 'ON' : 'OFF'}
                      </span>
                    </div>
                    <div className="px-4 py-2.5">
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        TDS
                      </span>
                      <span
                        data-testid="status-tds-summary"
                        className={`font-semibold ${
                          workspace.complianceConfig.tdsEnabled
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {workspace.complianceConfig.tdsEnabled ? 'ON' : 'OFF'}
                      </span>
                    </div>
                    <div className="px-4 py-2.5">
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        Filings
                      </span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {
                          workspace.complianceConfig.complianceItems.filter(
                            (item) => item.enabled
                          ).length
                        }
                        /{workspace.complianceConfig.complianceItems.length}
                      </span>
                    </div>
                  </div>
                </div>

                <ComplianceConfigPanel
                  config={workspace.complianceConfig}
                  onSave={async (next) => {
                    await workspace.saveComplianceConfig(next);
                    showToast('Tax & compliance settings saved');
                  }}
                  onReset={async () => {
                    await workspace.resetComplianceConfig();
                    showToast('Tax & compliance settings reset to defaults');
                  }}
                />
              </div>
            )}

            {activeNav === 'reports' && canAccessNav('reports', workspace.effectiveAccess) && (
              <ReportsView
                payrollRecords={payrollRecords}
                clientProductivity={clientProductivity}
                staff={workspace.staff}
                clients={workspace.clients}
                tasks={workspace.tasks}
                dutyLogs={workspace.dutyLogs}
                policy={workspace.payrollPolicy}
              />
            )}

            {activeNav === 'setup' && canAccessNav('setup', workspace.effectiveAccess) && (
              <PracticeSetupView
                userEmail={workspace.user?.email || null}
                syncingCloud={workspace.syncingCloud}
                clients={workspace.clients}
                staff={workspace.staff}
                collectionCounts={{
                  clients: workspace.clients.length,
                  staff: workspace.staff.length,
                  tasks: workspace.tasks.length,
                  dutyLogs: workspace.dutyLogs.length,
                  invoices: workspace.invoices.length,
                  expenses: workspace.expenses.length,
                  journalEntries: workspace.journalEntries.length,
                  bankTransactions: workspace.bankTransactions.length,
                  clientBudgets: workspace.clientBudgets.length,
                  notifications: workspace.notifications.length,
                }}
                legacySeedCount={workspace.legacySeedCount}
                onSignIn={workspace.signInWithGoogle}
                onAddClient={workspace.addClient}
                onEditClient={workspace.editClient}
                onDeleteClient={workspace.deleteClient}
                onAddStaff={workspace.addStaff}
                onEditStaff={workspace.editStaff}
                onDeleteStaff={workspace.deleteStaff}
                onPurgeLegacyTestData={workspace.purgeLegacyTestData}
                onExportBackupJson={workspace.exportWorkspaceBackupJson}
                complianceConfig={workspace.complianceConfig}
                onSaveComplianceConfig={workspace.saveComplianceConfig}
                onResetComplianceConfig={workspace.resetComplianceConfig}
                isAdmin={workspace.effectiveAccess.isAdmin}
                isGuestPreview={workspace.effectiveAccess.isGuestPreview}
                userAccessList={workspace.userAccessList}
                signedInUsers={workspace.signedInUsers}
                onSaveUserAccess={workspace.saveUserAccess}
                onCreateUserWithCredentials={workspace.createUserWithCredentials}
                onSendPasswordReset={workspace.sendPasswordReset}
                onToggleUserModule={workspace.toggleUserModule}
                onToggleUserActive={workspace.toggleUserActive}
                onUpdateUserRole={workspace.updateUserRole}
                onDeleteUserAccess={workspace.deleteUserAccess}
                onToast={showToast}
              />
            )}

            {activeNav === 'access' && canAccessNav('access', workspace.effectiveAccess) && (
              <UserAccessPanel
                userAccessList={workspace.userAccessList}
                signedInUsers={workspace.signedInUsers}
                staff={workspace.staff}
                isGuestPreview={workspace.effectiveAccess.isGuestPreview}
                onSaveUserAccess={workspace.saveUserAccess}
                onCreateUserWithCredentials={workspace.createUserWithCredentials}
                onSendPasswordReset={workspace.sendPasswordReset}
                onToggleModule={workspace.toggleUserModule}
                onToggleActive={workspace.toggleUserActive}
                onUpdateRole={workspace.updateUserRole}
                onDeleteUserAccess={workspace.deleteUserAccess}
                onToast={showToast}
              />
            )}
              </>
            )}
          </main>
        </div>
      </div>

      <AssignTaskModal
        isOpen={assignModalOpen}
        onClose={() => setAssignModalOpen(false)}
        staff={workspace.staff}
        clients={workspace.clients}
        onSubmit={async (input) => {
          await workspace.addTask(input);
          showToast(`Assigned "${input.title}"`);
        }}
      />

      <CommandSearchModal
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        staff={workspace.staff}
        clients={workspace.clients}
        tasks={workspace.tasks}
        invoices={workspace.invoices}
        effectiveAccess={workspace.effectiveAccess}
        onNavigate={setActiveNav}
        onOpenAssignModal={() => setAssignModalOpen(true)}
      />

      <ChangePasswordModal
        isOpen={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
        userLabel={formatLoginIdentifier(workspace.user.email || '')}
        onChangePassword={workspace.changeOwnPassword}
      />

      <ToastBar
        message={toastMessage}
        onDismiss={() => setToastMessage(null)}
      />
    </div>
  );
}
