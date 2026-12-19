import { FormEvent, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Cloud,
  Database,
  Download,
  Edit3,
  LocateFixed,
  LogIn,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  AccessModuleKey,
  AppUserProfile,
  ClientSite,
  ComplianceConfig,
  StaffMember,
  StaffPresenceStatus,
  UserAccessRecord,
  UserRole,
  WorkType,
} from '../types';
import {
  ClientSiteInput,
  CreateUserCredentialsInput,
  StaffInput,
  UserAccessInput,
} from '../hooks/useNextaWorkspace';
import { formatCurrencyINR } from '../utils/calculations';
import { getClientTaskCategories, WORK_TYPES } from '../utils/compliance';
import { todayIsoDate } from '../utils/seedDetection';
import { ComplianceConfigPanel } from './finance/ComplianceConfigPanel';
import { StaffAvatar } from './StaffAvatar';
import { ThemeSwitcher } from './ThemeSwitcher';
import { UserAccessPanel } from './UserAccessPanel';

interface PracticeSetupViewProps {
  userEmail: string | null;
  syncingCloud: boolean;
  clients: ClientSite[];
  staff: StaffMember[];
  collectionCounts: {
    clients: number;
    staff: number;
    tasks: number;
    dutyLogs: number;
    invoices: number;
    expenses: number;
    journalEntries: number;
    bankTransactions: number;
    clientBudgets: number;
    notifications: number;
  };
  legacySeedCount: number;
  onSignIn: () => void;
  onAddClient: (input: ClientSiteInput) => Promise<void>;
  onEditClient: (clientId: string, input: ClientSiteInput) => Promise<void>;
  onDeleteClient: (clientId: string) => Promise<void>;
  onAddStaff: (input: StaffInput) => Promise<void>;
  onEditStaff: (staffId: string, input: StaffInput) => Promise<void>;
  onDeleteStaff: (staffId: string) => Promise<void>;
  onPurgeLegacyTestData: () => Promise<{ removedCount: number }>;
  onExportBackupJson: () => string;
  complianceConfig: ComplianceConfig;
  onSaveComplianceConfig: (next: Partial<ComplianceConfig>) => Promise<void>;
  onResetComplianceConfig: () => Promise<void>;
  isAdmin: boolean;
  isGuestPreview: boolean;
  userAccessList: UserAccessRecord[];
  signedInUsers: AppUserProfile[];
  onSaveUserAccess: (input: UserAccessInput) => Promise<void>;
  onCreateUserWithCredentials?: (
    input: CreateUserCredentialsInput
  ) => Promise<{ ok: boolean; email?: string; error?: string }>;
  onSendPasswordReset?: (
    usernameOrEmail: string
  ) => Promise<{ ok: boolean; message: string }>;
  onToggleUserModule: (accessId: string, moduleKey: AccessModuleKey, enabled: boolean) => Promise<void>;
  onToggleUserActive: (accessId: string, active: boolean) => Promise<void>;
  onUpdateUserRole: (accessId: string, role: UserRole) => Promise<void>;
  onDeleteUserAccess: (accessId: string) => Promise<void>;
  onToast: (message: string) => void;
}

type SetupTab = 'clients' | 'staff' | 'compliance' | 'access' | 'database';

const STAFF_STATUSES: Array<{ value: StaffPresenceStatus; label: string }> = [
  { value: 'on-site', label: 'On-Site' },
  { value: 'remote', label: 'Remote' },
  { value: 'in-transit', label: 'In Transit' },
  { value: 'off-duty', label: 'Off-Duty' },
];

const DEFAULT_CLIENT_FORM: ClientSiteInput = {
  name: '',
  siteCode: '',
  workCategory: 'GST & Tax Filing',
  workCategories: ['GST & Tax Filing'],
  agreedAmount: 0,
  city: '',
  address: '',
  lat: 19.076,
  lng: 72.8777,
  geofenceRadiusMeters: 300,
};

const DEFAULT_STAFF_FORM: StaffInput = {
  name: '',
  designation: '',
  department: 'Audit & Assurance',
  baseSalary: 40000,
  hourlyRate: 350,
  status: 'on-site',
  currentSiteId: '',
};

export function PracticeSetupView({
  userEmail,
  syncingCloud,
  clients,
  staff,
  collectionCounts,
  legacySeedCount,
  onSignIn,
  onAddClient,
  onEditClient,
  onDeleteClient,
  onAddStaff,
  onEditStaff,
  onDeleteStaff,
  onPurgeLegacyTestData,
  onExportBackupJson,
  complianceConfig,
  onSaveComplianceConfig,
  onResetComplianceConfig,
  isAdmin,
  isGuestPreview,
  userAccessList,
  signedInUsers,
  onSaveUserAccess,
  onCreateUserWithCredentials,
  onSendPasswordReset,
  onToggleUserModule,
  onToggleUserActive,
  onUpdateUserRole,
  onDeleteUserAccess,
  onToast,
}: PracticeSetupViewProps) {
  const [activeTab, setActiveTab] = useState<SetupTab>('clients');
  const [clientSearch, setClientSearch] = useState('');
  const [staffSearch, setStaffSearch] = useState('');

  // Client form state
  const [clientFormOpen, setClientFormOpen] = useState(false);
  const [editingClientId, setEditingClientId] = useState<string | null>(null);
  const [clientForm, setClientForm] = useState<ClientSiteInput>(DEFAULT_CLIENT_FORM);
  const [locatingGps, setLocatingGps] = useState(false);
  const [confirmDeleteClientId, setConfirmDeleteClientId] = useState<string | null>(null);

  // Staff form state
  const [staffFormOpen, setStaffFormOpen] = useState(false);
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [staffForm, setStaffForm] = useState<StaffInput>(DEFAULT_STAFF_FORM);
  const [confirmDeleteStaffId, setConfirmDeleteStaffId] = useState<string | null>(null);

  // Cleanup state
  const [purging, setPurging] = useState(false);

  const clientById = useMemo(() => {
    const map: Record<string, ClientSite> = {};
    for (const c of clients) map[c.id] = c;
    return map;
  }, [clients]);

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter((c) =>
      [c.name, c.siteCode, c.workCategory, c.city, c.address]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [clients, clientSearch]);

  const filteredStaff = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    if (!q) return staff;
    return staff.filter((s) =>
      [s.name, s.designation, s.department, clientById[s.currentSiteId]?.name || '']
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [staff, staffSearch, clientById]);

  const openNewClientForm = () => {
    setEditingClientId(null);
    setClientForm(DEFAULT_CLIENT_FORM);
    setClientFormOpen(true);
  };

  const openEditClientForm = (client: ClientSite) => {
    const categories = getClientTaskCategories(client);
    setEditingClientId(client.id);
    setClientForm({
      name: client.name,
      siteCode: client.siteCode,
      workCategory: categories[0] || client.workCategory,
      workCategories: categories.length > 0 ? categories : [client.workCategory],
      agreedAmount: client.agreedAmount ?? 0,
      city: client.city,
      address: client.address,
      lat: client.lat,
      lng: client.lng,
      geofenceRadiusMeters: client.geofenceRadiusMeters,
    });
    setClientFormOpen(true);
  };

  const toggleClientTask = (task: WorkType) => {
    setClientForm((prev) => {
      const current =
        Array.isArray(prev.workCategories) && prev.workCategories.length > 0
          ? prev.workCategories
          : [prev.workCategory];
      const exists = current.includes(task);
      const next = exists
        ? current.filter((item) => item !== task)
        : [...current, task];
      if (next.length === 0) return prev;
      return {
        ...prev,
        workCategories: next,
        workCategory: next[0],
      };
    });
  };

  const handleUseCurrentGps = () => {
    if (!navigator.geolocation) {
      onToast('Browser geolocation is unavailable on this device.');
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setClientForm((prev) => ({
          ...prev,
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        }));
        setLocatingGps(false);
        onToast('Captured current GPS coordinates for site geofence.');
      },
      () => {
        setLocatingGps(false);
        onToast('Could not read GPS location. Enter latitude & longitude manually.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSaveClient = async (e: FormEvent) => {
    e.preventDefault();
    if (!clientForm.name.trim() || !clientForm.siteCode.trim()) return;
    const selectedTasks =
      Array.isArray(clientForm.workCategories) &&
      clientForm.workCategories.length > 0
        ? clientForm.workCategories
        : [clientForm.workCategory];
    const payload: ClientSiteInput = {
      ...clientForm,
      name: clientForm.name.trim(),
      siteCode: clientForm.siteCode.trim().toUpperCase(),
      workCategory: selectedTasks[0],
      workCategories: selectedTasks,
      agreedAmount: Math.max(0, Math.round(Number(clientForm.agreedAmount) || 0)),
      city: clientForm.city.trim() || 'HQ',
      address: clientForm.address.trim() || clientForm.city.trim() || 'Client Office',
    };
    if (editingClientId) {
      await onEditClient(editingClientId, payload);
      onToast(`Updated client site "${payload.name}"`);
    } else {
      await onAddClient(payload);
      onToast(`Added client site "${payload.name}"`);
    }
    setClientFormOpen(false);
    setEditingClientId(null);
    setClientForm(DEFAULT_CLIENT_FORM);
  };

  const openNewStaffForm = () => {
    setEditingStaffId(null);
    setStaffForm({
      ...DEFAULT_STAFF_FORM,
      currentSiteId: clients[0]?.id || '',
    });
    setStaffFormOpen(true);
  };

  const openEditStaffForm = (member: StaffMember) => {
    setEditingStaffId(member.id);
    setStaffForm({
      name: member.name,
      designation: member.designation,
      department: member.department,
      baseSalary: member.baseSalary,
      hourlyRate: member.hourlyRate,
      status: member.status,
      currentSiteId: member.currentSiteId,
    });
    setStaffFormOpen(true);
  };

  const handleSaveStaff = async (e: FormEvent) => {
    e.preventDefault();
    if (!staffForm.name.trim() || !staffForm.designation.trim()) return;
    const payload: StaffInput = {
      ...staffForm,
      name: staffForm.name.trim(),
      designation: staffForm.designation.trim(),
      department: staffForm.department.trim() || 'Accounting & Audit',
    };
    if (editingStaffId) {
      await onEditStaff(editingStaffId, payload);
      onToast(`Updated staff profile for "${payload.name}"`);
    } else {
      await onAddStaff(payload);
      onToast(`Added "${payload.name}" to staff roster`);
    }
    setStaffFormOpen(false);
    setEditingStaffId(null);
    setStaffForm(DEFAULT_STAFF_FORM);
  };

  const handleDownloadBackup = () => {
    const json = onExportBackupJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `nexta-professional-backup-${todayIsoDate()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    onToast('Downloaded full practice JSON backup');
  };

  const handlePurgeLegacy = async () => {
    setPurging(true);
    try {
      const { removedCount } = await onPurgeLegacyTestData();
      onToast(
        removedCount > 0
          ? `Removed ${removedCount} legacy sample records. All your real data is untouched.`
          : 'No legacy test records found.'
      );
    } finally {
      setPurging(false);
    }
  };

  const totalStoredRecords = Object.values(collectionCounts).reduce(
    (sum, n) => sum + n,
    0
  );

  const collectionItems = [
    { key: 'clients', label: 'Client Sites', count: collectionCounts.clients },
    { key: 'staff', label: 'Staff Roster', count: collectionCounts.staff },
    { key: 'tasks', label: 'Accounting Tasks', count: collectionCounts.tasks },
    { key: 'dutyLogs', label: 'GPS Duty Logs', count: collectionCounts.dutyLogs },
    { key: 'invoices', label: 'GST Invoices', count: collectionCounts.invoices },
    { key: 'expenses', label: 'Expense Claims', count: collectionCounts.expenses },
    { key: 'journalEntries', label: 'Journal Vouchers', count: collectionCounts.journalEntries },
    { key: 'bankTransactions', label: 'Bank & Cash Entries', count: collectionCounts.bankTransactions },
    { key: 'clientBudgets', label: 'Client Budgets', count: collectionCounts.clientBudgets },
    { key: 'notifications', label: 'Operations Alerts', count: collectionCounts.notifications },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Practice Setup &amp; Master Data
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Manage your real client sites, staff roster &amp; salary rates, and organized Firestore cloud database.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveTab('clients');
              openNewClientForm();
            }}
            data-testid="setup-add-client-btn"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
          >
            <Plus className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            Add Client Site
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('staff');
              openNewStaffForm();
            }}
            data-testid="setup-add-staff-btn"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-xl hover:bg-blue-700 transition-colors shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Add Staff Member
          </button>
        </div>
      </section>

      {/* Workspace Appearance & Theme Studio */}
      <ThemeSwitcher
        variant="gallery"
        onSelectTheme={(_, name) =>
          onToast(`Workspace theme switched to ${name}`)
        }
      />

      {/* Section Tabs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-1.5 inline-flex flex-wrap gap-1 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <button
          type="button"
          onClick={() => setActiveTab('clients')}
          data-testid="setup-tab-clients"
          className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl transition-colors ${
            activeTab === 'clients'
              ? 'bg-blue-50 text-blue-700 dark:text-blue-300 font-semibold'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Building2 className="w-4 h-4" />
          Client Sites ({clients.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('staff')}
          data-testid="setup-tab-staff"
          className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl transition-colors ${
            activeTab === 'staff'
              ? 'bg-blue-50 text-blue-700 dark:text-blue-300 font-semibold'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Users className="w-4 h-4" />
          Staff Roster ({staff.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('compliance')}
          data-testid="setup-tab-compliance"
          className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl transition-colors ${
            activeTab === 'compliance'
              ? 'bg-blue-50 text-blue-700 dark:text-blue-300 font-semibold'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          Tax &amp; Compliance
        </button>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setActiveTab('access')}
            data-testid="setup-tab-access"
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl transition-colors ${
              activeTab === 'access'
                ? 'bg-blue-50 text-blue-700 dark:text-blue-300 font-semibold'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Users className="w-4 h-4" />
            User Access ({userAccessList.length + 1})
          </button>
        )}
        <button
          type="button"
          onClick={() => setActiveTab('database')}
          data-testid="setup-tab-database"
          className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl transition-colors ${
            activeTab === 'database'
              ? 'bg-blue-50 text-blue-700 dark:text-blue-300 font-semibold'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Database className="w-4 h-4" />
          Database &amp; Backups
        </button>
      </div>

      {/* TAB 1: CLIENT SITES */}
      {activeTab === 'clients' && (
        <div className="space-y-5">
          {clientFormOpen && (
            <form
              onSubmit={handleSaveClient}
              data-testid="setup-client-form"
              className="bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-400/30 rounded-2xl p-6 shadow-xs space-y-5"
            >
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-3.5">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {editingClientId ? 'Edit Client Site' : 'Register New Client Site'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Configure client office details and GPS geofence coordinates for field verification.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setClientFormOpen(false)}
                  className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Client Organization Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={clientForm.name}
                    onChange={(e) =>
                      setClientForm((p) => ({ ...p, name: e.target.value }))
                    }
                    placeholder="e.g., Apex Manufacturing Pvt Ltd"
                    data-testid="client-name-input"
                    className="w-full h-10 px-3.5 text-sm bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Site Code *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={32}
                    value={clientForm.siteCode}
                    onChange={(e) =>
                      setClientForm((p) => ({
                        ...p,
                        siteCode: e.target.value.toUpperCase(),
                      }))
                    }
                    placeholder="e.g., APX-01"
                    data-testid="client-code-input"
                    className="w-full h-10 px-3.5 text-sm font-mono bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="md:col-span-2">
                  <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Assigned Tasks / Services (Select one or more) *
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {WORK_TYPES.map((task) => {
                      const checked = (
                        clientForm.workCategories || [clientForm.workCategory]
                      ).includes(task);
                      return (
                        <label
                          key={task}
                          className={`flex items-center gap-2 px-3 py-2 text-xs rounded-xl border cursor-pointer transition-colors ${
                            checked
                              ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-500/15 text-blue-900 dark:text-blue-200 font-medium'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-slate-800'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleClientTask(task)}
                            data-testid={`client-task-check-${task}`}
                            className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 shrink-0"
                          />
                          <span className="truncate">{task}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Agreed Whole Amount (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={clientForm.agreedAmount ?? 0}
                    onChange={(e) =>
                      setClientForm((p) => ({
                        ...p,
                        agreedAmount: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    placeholder="e.g., 85000"
                    data-testid="client-agreed-amount-input"
                    className="w-full h-10 px-3.5 text-sm font-mono font-semibold bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Auto-fills when creating a bill (editable anytime).
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    City *
                  </label>
                  <input
                    type="text"
                    required
                    value={clientForm.city}
                    onChange={(e) =>
                      setClientForm((p) => ({ ...p, city: e.target.value }))
                    }
                    placeholder="e.g., Mumbai"
                    data-testid="client-city-input"
                    className="w-full h-10 px-3.5 text-sm bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Geofence Radius (meters)
                  </label>
                  <input
                    type="number"
                    min={25}
                    max={10000}
                    value={clientForm.geofenceRadiusMeters}
                    onChange={(e) =>
                      setClientForm((p) => ({
                        ...p,
                        geofenceRadiusMeters: Number(e.target.value) || 300,
                      }))
                    }
                    className="w-full h-10 px-3.5 text-sm font-mono bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Site Address
                  </label>
                  <input
                    type="text"
                    value={clientForm.address}
                    onChange={(e) =>
                      setClientForm((p) => ({ ...p, address: e.target.value }))
                    }
                    placeholder="Building, floor, street, industrial estate or locality"
                    data-testid="client-address-input"
                    className="w-full h-10 px-3.5 text-sm bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Latitude
                  </label>
                  <input
                    type="number"
                    step="0.000001"
                    min={-90}
                    max={90}
                    value={clientForm.lat}
                    onChange={(e) =>
                      setClientForm((p) => ({
                        ...p,
                        lat: Number(e.target.value),
                      }))
                    }
                    className="w-full h-10 px-3.5 text-sm font-mono bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Longitude
                  </label>
                  <input
                    type="number"
                    step="0.000001"
                    min={-180}
                    max={180}
                    value={clientForm.lng}
                    onChange={(e) =>
                      setClientForm((p) => ({
                        ...p,
                        lng: Number(e.target.value),
                      }))
                    }
                    className="w-full h-10 px-3.5 text-sm font-mono bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={handleUseCurrentGps}
                    disabled={locatingGps}
                    className="w-full h-10 inline-flex items-center justify-center gap-2 px-3.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl transition-colors"
                  >
                    <LocateFixed className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    {locatingGps ? 'Locating GPS...' : 'Use Current GPS'}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setClientFormOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="save-client-btn"
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors"
                >
                  {editingClientId ? 'Save Changes' : 'Save Client Site'}
                </button>
              </div>
            </form>
          )}

          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={clientSearch}
                  onChange={(e) => setClientSearch(e.target.value)}
                  placeholder="Search client sites by name, code, city, or service..."
                  className="w-full h-9 pl-9 pr-3.5 text-sm bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={openNewClientForm}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 hover:bg-blue-100/80 rounded-xl transition-colors shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                New Client Site
              </button>
            </div>

            {filteredClients.length === 0 ? (
              <div className="px-6 py-12 text-center space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 flex items-center justify-center mx-auto">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {clients.length === 0
                      ? 'No client sites registered yet'
                      : 'No client sites match your search'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                    Add your client offices and field locations with GPS geofences to assign accounting duties, log site hours, and raise GST invoices.
                  </p>
                </div>
                {clients.length === 0 && (
                  <button
                    type="button"
                    onClick={openNewClientForm}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Register First Client Site
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800/80 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-slate-800/50">
                      <th className="px-6 py-3">Client &amp; Code</th>
                      <th className="px-4 py-3">Tasks / Services</th>
                      <th className="px-4 py-3 text-right">Agreed Fee</th>
                      <th className="px-4 py-3">Location</th>
                      <th className="px-4 py-3">GPS Geofence</th>
                      <th className="px-6 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredClients.map((client) => {
                      const assignedTasks = getClientTaskCategories(client);
                      return (
                      <tr key={client.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/60">
                        <td className="px-6 py-3.5">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {client.name}
                          </p>
                          <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                            {client.siteCode}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-700 dark:text-slate-300 max-w-[230px]">
                          {assignedTasks.join(', ')}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {client.agreedAmount && client.agreedAmount > 0
                            ? formatCurrencyINR(client.agreedAmount)
                            : '—'}
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                            {client.city}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                            {client.address}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-xs font-mono text-slate-600 dark:text-slate-300">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                            {client.lat.toFixed(4)}, {client.lng.toFixed(4)}
                          </span>
                          <span className="block text-[11px] text-slate-400 dark:text-slate-500">
                            Radius: {client.geofenceRadiusMeters}m
                          </span>
                        </td>
                        <td className="px-6 py-3.5 text-right whitespace-nowrap">
                          {confirmDeleteClientId === client.id ? (
                            <span className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  await onDeleteClient(client.id);
                                  setConfirmDeleteClientId(null);
                                  onToast(`Removed "${client.name}"`);
                                }}
                                className="px-2.5 py-1 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteClientId(null)}
                                className="px-2 py-1 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditClientForm(client)}
                                aria-label={`Edit ${client.name}`}
                                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-300 hover:bg-blue-50 rounded-lg transition-colors"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteClientId(client.id)}
                                aria-label={`Delete ${client.name}`}
                                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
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
          </div>
        </div>
      )}

      {/* TAB 2: STAFF ROSTER */}
      {activeTab === 'staff' && (
        <div className="space-y-5">
          {staffFormOpen && (
            <form
              onSubmit={handleSaveStaff}
              data-testid="setup-staff-form"
              className="bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-400/30 rounded-2xl p-6 shadow-xs space-y-5"
            >
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-3.5">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {editingStaffId ? 'Edit Staff Profile' : 'Add Accounting Staff Member'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Set monthly base retainer and site hourly rate used automatically by payroll and profitability calculators.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStaffFormOpen(false)}
                  className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={staffForm.name}
                    onChange={(e) =>
                      setStaffForm((p) => ({ ...p, name: e.target.value }))
                    }
                    placeholder="e.g., Neha Verma"
                    data-testid="staff-name-input"
                    className="w-full h-10 px-3.5 text-sm bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Designation *
                  </label>
                  <input
                    type="text"
                    required
                    value={staffForm.designation}
                    onChange={(e) =>
                      setStaffForm((p) => ({
                        ...p,
                        designation: e.target.value,
                      }))
                    }
                    placeholder="e.g., Senior Audit Associate"
                    data-testid="staff-designation-input"
                    className="w-full h-10 px-3.5 text-sm bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Department
                  </label>
                  <input
                    type="text"
                    value={staffForm.department}
                    onChange={(e) =>
                      setStaffForm((p) => ({
                        ...p,
                        department: e.target.value,
                      }))
                    }
                    placeholder="e.g., GST & Direct Tax"
                    data-testid="staff-department-input"
                    className="w-full h-10 px-3.5 text-sm bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Monthly Base Salary (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10000000}
                    value={staffForm.baseSalary}
                    onChange={(e) =>
                      setStaffForm((p) => ({
                        ...p,
                        baseSalary: Number(e.target.value) || 0,
                      }))
                    }
                    data-testid="staff-base-salary-input"
                    className="w-full h-10 px-3.5 text-sm font-mono bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Hourly Site Rate (₹ / hr)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    value={staffForm.hourlyRate}
                    onChange={(e) =>
                      setStaffForm((p) => ({
                        ...p,
                        hourlyRate: Number(e.target.value) || 0,
                      }))
                    }
                    data-testid="staff-hourly-rate-input"
                    className="w-full h-10 px-3.5 text-sm font-mono bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Default Status
                  </label>
                  <select
                    value={staffForm.status}
                    onChange={(e) =>
                      setStaffForm((p) => ({
                        ...p,
                        status: e.target.value as StaffPresenceStatus,
                      }))
                    }
                    className="w-full h-10 px-3 text-sm bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                  >
                    {STAFF_STATUSES.map((st) => (
                      <option key={st.value} value={st.value}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-3">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Default Assigned Client Site (Optional)
                  </label>
                  <select
                    value={staffForm.currentSiteId || ''}
                    onChange={(e) =>
                      setStaffForm((p) => ({
                        ...p,
                        currentSiteId: e.target.value,
                      }))
                    }
                    className="w-full h-10 px-3 text-sm bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                  >
                    <option value="">HQ / Unassigned</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.siteCode}) — {c.city}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setStaffFormOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="save-staff-btn"
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors"
                >
                  {editingStaffId ? 'Save Changes' : 'Add to Roster'}
                </button>
              </div>
            </form>
          )}

          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={staffSearch}
                  onChange={(e) => setStaffSearch(e.target.value)}
                  placeholder="Search staff by name, designation, department, or site..."
                  className="w-full h-9 pl-9 pr-3.5 text-sm bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={openNewStaffForm}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 hover:bg-blue-100/80 rounded-xl transition-colors shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                New Staff Member
              </button>
            </div>

            {filteredStaff.length === 0 ? (
              <div className="px-6 py-12 text-center space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 flex items-center justify-center mx-auto">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {staff.length === 0
                      ? 'No staff members added yet'
                      : 'No staff match your search'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                    Add your accounting staff with monthly base salary and site hourly rates to enable duty assignment, GPS attendance, and automated payroll.
                  </p>
                </div>
                {staff.length === 0 && (
                  <button
                    type="button"
                    onClick={openNewStaffForm}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Add First Staff Member
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800/80 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-slate-800/50">
                      <th className="px-6 py-3">Staff Member</th>
                      <th className="px-4 py-3">Department</th>
                      <th className="px-4 py-3">Base Salary</th>
                      <th className="px-4 py-3">Site Hourly Rate</th>
                      <th className="px-4 py-3">Current Site</th>
                      <th className="px-6 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredStaff.map((member) => {
                      const site = clientById[member.currentSiteId];
                      return (
                        <tr key={member.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/60">
                          <td className="px-6 py-3.5">
                            <div className="flex items-center gap-3">
                              <StaffAvatar
                                name={member.name}
                                src={member.avatarUrl}
                                size="sm"
                              />
                              <div>
                                <p className="font-semibold text-slate-900 dark:text-slate-100">
                                  {member.name}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                  {member.designation}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-slate-700 dark:text-slate-300">
                            {member.department}
                          </td>
                          <td className="px-4 py-3.5 text-xs font-mono font-medium text-slate-900 dark:text-slate-100">
                            {formatCurrencyINR(member.baseSalary)}/mo
                          </td>
                          <td className="px-4 py-3.5 text-xs font-mono text-slate-700 dark:text-slate-300">
                            {formatCurrencyINR(member.hourlyRate)}/hr
                          </td>
                          <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                            {site ? `${site.name} (${site.siteCode})` : 'HQ / Unassigned'}
                          </td>
                          <td className="px-6 py-3.5 text-right whitespace-nowrap">
                            {confirmDeleteStaffId === member.id ? (
                              <span className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onDeleteStaff(member.id);
                                    setConfirmDeleteStaffId(null);
                                    onToast(`Removed "${member.name}"`);
                                  }}
                                  className="px-2.5 py-1 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteStaffId(null)}
                                  className="px-2 py-1 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                                >
                                  Cancel
                                </button>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditStaffForm(member)}
                                  aria-label={`Edit ${member.name}`}
                                  className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-300 hover:bg-blue-50 rounded-lg transition-colors"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteStaffId(member.id)}
                                  aria-label={`Delete ${member.name}`}
                                  className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition-colors"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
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
          </div>
        </div>
      )}

      {/* TAB 3: TAX & COMPLIANCE SETUP */}
      {activeTab === 'compliance' && (
        <ComplianceConfigPanel
          config={complianceConfig}
          onSave={async (next) => {
            await onSaveComplianceConfig(next);
            onToast('Tax & compliance settings saved');
          }}
          onReset={async () => {
            await onResetComplianceConfig();
            onToast('Tax & compliance settings reset to defaults');
          }}
        />
      )}

      {/* TAB 4: USER ACCESS */}
      {isAdmin && activeTab === 'access' && (
        <UserAccessPanel
          userAccessList={userAccessList}
          signedInUsers={signedInUsers}
          staff={staff}
          isGuestPreview={isGuestPreview}
          onSaveUserAccess={onSaveUserAccess}
          onCreateUserWithCredentials={onCreateUserWithCredentials}
          onSendPasswordReset={onSendPasswordReset}
          onToggleModule={onToggleUserModule}
          onToggleActive={onToggleUserActive}
          onUpdateRole={onUpdateUserRole}
          onDeleteUserAccess={onDeleteUserAccess}
          onToast={onToast}
        />
      )}

      {/* TAB 5: DATABASE & DATA SAFETY */}
      {activeTab === 'database' && (
        <div className="space-y-5">
          {/* Cloud Sync & Data Protection Guarantee */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-6 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="flex items-start gap-4">
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                  userEmail
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400'
                    : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400'
                }`}
              >
                {userEmail ? (
                  <ShieldCheck className="w-5 h-5" />
                ) : (
                  <Cloud className="w-5 h-5" />
                )}
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {userEmail
                    ? 'Firestore Cloud Persistence Active'
                    : 'Sign In to Save Future Data Permanently'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 max-w-2xl leading-relaxed">
                  {userEmail
                    ? `Signed in as ${userEmail}. All clients, staff, duties, GPS shifts, payroll policies, invoices, expenses, journals, bank entries, and client budgets are saved directly to your dedicated Firestore collections and are never overwritten or auto-seeded.`
                    : 'You are currently in a local session. Sign in with your Google account so every client site, staff member, shift, payroll calculation, and accounting entry is stored safely in Firestore across refreshes and devices.'}
                </p>
                {syncingCloud && (
                  <p className="text-xs text-blue-600 dark:text-blue-400 font-medium mt-1.5">
                    Syncing records with Firestore...
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {!userEmail && (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors"
                >
                  <LogIn className="w-4 h-4" />
                  Sign in with Google
                </button>
              )}
              <button
                type="button"
                onClick={handleDownloadBackup}
                data-testid="download-backup-btn"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 rounded-xl transition-colors"
              >
                <Download className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                Download JSON Backup
              </button>
            </div>
          </div>

          {/* Conditional Legacy Sample Data Cleanup (ONLY shown when old sample docs exist) */}
          {legacySeedCount > 0 && (
            <div className="bg-amber-50/70 border border-amber-200 dark:border-amber-800/70 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-amber-950 dark:text-amber-100">
                  Legacy Sample Records Detected ({legacySeedCount})
                </h3>
                <p className="text-xs text-amber-800 dark:text-amber-300 mt-1 max-w-2xl leading-relaxed">
                  Earlier demo records from initial setup were found in your Firestore database. Clicking below removes only those exact sample records — every real client, staff member, task, and financial entry you create is strictly preserved.
                </p>
              </div>
              <button
                type="button"
                disabled={purging}
                onClick={handlePurgeLegacy}
                data-testid="purge-legacy-seed-btn"
                className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-xl transition-colors disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {purging ? 'Removing Sample Data...' : 'Remove Legacy Test Data'}
              </button>
            </div>
          )}

          {/* Organized Collection Inventory */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Organized Database Collections
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Live record inventory across all 10 operational and financial Firestore collections.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                {totalStoredRecords} total records
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-x divide-y divide-slate-100 dark:divide-slate-800/80">
              {collectionItems.map((item) => (
                <div key={item.key} className="p-5">
                  <p className="text-xs text-slate-500 dark:text-slate-400">{item.label}</p>
                  <p className="mt-1.5 text-2xl font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                    {item.count}
                  </p>
                  <p className="mt-1 text-[11px] font-mono text-slate-400 dark:text-slate-500">
                    /{item.key}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
