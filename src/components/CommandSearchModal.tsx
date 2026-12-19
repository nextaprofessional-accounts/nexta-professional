import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Building2,
  CheckSquare,
  FileText,
  Landmark,
  LayoutDashboard,
  MapPin,
  Search,
  ShieldCheck,
  User,
  Wallet,
  X,
} from 'lucide-react';
import {
  AccountingTask,
  ClientInvoice,
  ClientSite,
  EffectiveAccess,
  NavSection,
  StaffMember,
} from '../types';
import { canAccessNav } from '../utils/accessControl';
import { formatCurrencyINR } from '../utils/calculations';

interface CommandSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  staff: StaffMember[];
  clients: ClientSite[];
  tasks: AccountingTask[];
  invoices: ClientInvoice[];
  effectiveAccess: EffectiveAccess;
  onNavigate: (section: NavSection) => void;
  onOpenAssignModal: () => void;
}

interface SearchResultItem {
  id: string;
  group: 'Modules & Actions' | 'Staff' | 'Client Sites' | 'Tasks' | 'Invoices';
  title: string;
  subtitle: string;
  meta?: string;
  icon: typeof Search;
  onSelect: () => void;
}

export function CommandSearchModal({
  isOpen,
  onClose,
  staff,
  clients,
  tasks,
  invoices,
  effectiveAccess,
  onNavigate,
  onOpenAssignModal,
}: CommandSearchModalProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const allItems = useMemo<SearchResultItem[]>(() => {
    const items: SearchResultItem[] = [];

    if (canAccessNav('overview', effectiveAccess)) {
      items.push({
        id: 'mod-overview',
        group: 'Modules & Actions',
        title: 'Executive Overview',
        subtitle: 'Firm operations, live deployment, and revenue summary',
        icon: LayoutDashboard,
        onSelect: () => onNavigate('overview'),
      });
    }
    if (canAccessNav('tasks', effectiveAccess)) {
      items.push({
        id: 'mod-tasks',
        group: 'Modules & Actions',
        title: 'Tasks & Duties Workspace',
        subtitle: 'Kanban board, progress sliders, and client follow-up register',
        icon: CheckSquare,
        onSelect: () => onNavigate('tasks'),
      });
    }
    if (canAccessNav('gps', effectiveAccess)) {
      items.push({
        id: 'mod-gps',
        group: 'Modules & Actions',
        title: 'Live GPS & Multi-Site Dispatch',
        subtitle: 'Interactive client geofence map, shift check-ins & reallocation',
        icon: MapPin,
        onSelect: () => onNavigate('gps'),
      });
    }
    if (canAccessNav('payroll', effectiveAccess)) {
      items.push({
        id: 'mod-payroll',
        group: 'Modules & Actions',
        title: 'Monthly Payroll & Payslips',
        subtitle: 'Site hours, OT multiplier, performance bonus & printable slips',
        icon: Wallet,
        onSelect: () => onNavigate('payroll'),
      });
    }
    if (canAccessNav('finance', effectiveAccess)) {
      items.push({
        id: 'mod-finance',
        group: 'Modules & Actions',
        title: 'Billing, P&L & General Ledger',
        subtitle: 'Income statement, bills, receivables & payables ledgers',
        icon: Landmark,
        onSelect: () => onNavigate('finance'),
      });
    }
    if (canAccessNav('compliance', effectiveAccess)) {
      items.push({
        id: 'mod-compliance',
        group: 'Modules & Actions',
        title: 'Tax & Compliance Settings',
        subtitle: 'Turn GST, TDS, and compliance filings completely on or off',
        icon: ShieldCheck,
        onSelect: () => onNavigate('compliance'),
      });
    }
    if (canAccessNav('reports', effectiveAccess)) {
      items.push({
        id: 'mod-reports',
        group: 'Modules & Actions',
        title: 'Automated Reports & Analytics',
        subtitle: 'Productivity charts, utilization matrix & CSV exports',
        icon: BarChart3,
        onSelect: () => onNavigate('reports'),
      });
    }
    if (canAccessNav('access', effectiveAccess)) {
      items.push({
        id: 'mod-access',
        group: 'Modules & Actions',
        title: 'User Access & Module Permissions',
        subtitle: 'Manage staff Google login approval and per-module switches',
        icon: ShieldCheck,
        onSelect: () => onNavigate('access'),
      });
    }
    if (canAccessNav('tasks', effectiveAccess)) {
      items.push({
        id: 'act-assign',
        group: 'Modules & Actions',
        title: 'Assign New Client Accounting Duty',
        subtitle: 'Create and assign a new deliverable to field staff',
        meta: 'Action',
        icon: CheckSquare,
        onSelect: () => onOpenAssignModal(),
      });
    }

    if (canAccessNav('gps', effectiveAccess)) {
      for (const s of staff) {
        items.push({
          id: `staff-${s.id}`,
          group: 'Staff',
          title: s.name,
          subtitle: `${s.designation} · ${s.department}`,
          meta: s.status,
          icon: User,
          onSelect: () => onNavigate('gps'),
        });
      }

      for (const c of clients) {
        items.push({
          id: `client-${c.id}`,
          group: 'Client Sites',
          title: c.name,
          subtitle: `${c.siteCode} · ${c.workCategory} · ${c.city}`,
          icon: Building2,
          onSelect: () => onNavigate('gps'),
        });
      }
    }

    if (canAccessNav('tasks', effectiveAccess)) {
      for (const t of tasks.slice(0, 8)) {
        items.push({
          id: `task-${t.id}`,
          group: 'Tasks',
          title: t.title,
          subtitle: `${t.clientName} · ${t.assigneeName}`,
          meta: `${t.progress}%`,
          icon: CheckSquare,
          onSelect: () => onNavigate('tasks'),
        });
      }
    }

    if (canAccessNav('finance', effectiveAccess)) {
      for (const inv of invoices.slice(0, 6)) {
        items.push({
          id: `inv-${inv.id}`,
          group: 'Invoices',
          title: `${inv.invoiceNumber} — ${inv.clientName}`,
          subtitle: inv.workScope,
          meta: `${formatCurrencyINR(inv.netReceivable)} · ${inv.status}`,
          icon: FileText,
          onSelect: () => onNavigate('finance'),
        });
      }
    }

    return items;
  }, [staff, clients, tasks, invoices, effectiveAccess, onNavigate, onOpenAssignModal]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 10);
    return allItems
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.group.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [allItems, query]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-slate-950/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Quick search and navigation"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a module, staff member, client site, task, or invoice..."
            aria-label="Search workspace"
            className="flex-1 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none bg-transparent"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick search"
            className="p-1 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
          {filtered.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                No matching records for “{query}”
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Try searching by client name, invoice number, staff name, or module.
              </p>
            </div>
          ) : (
            filtered.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    item.onSelect();
                    onClose();
                  }}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:bg-blue-50 group-hover:text-blue-700 flex items-center justify-center shrink-0 transition-colors">
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {item.group} · {item.subtitle}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {item.meta && (
                      <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 capitalize">
                        {item.meta}
                      </span>
                    )}
                    <ArrowRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 group-hover:text-blue-700 transition-colors" />
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span>Click any result to jump immediately</span>
          <span className="font-mono">ESC to close</span>
        </div>
      </div>
    </div>
  );
}
