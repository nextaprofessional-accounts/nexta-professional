import { FormEvent, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Mail,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  AccessModuleKey,
  AppUserProfile,
  ModulePermissions,
  StaffMember,
  UserAccessRecord,
  UserRole,
} from '../types';
import {
  CreateUserCredentialsInput,
  UserAccessInput,
} from '../hooks/useNextaWorkspace';
import {
  ACCESS_MODULES,
  ADMIN_EMAIL,
  countEnabledModules,
  formatLoginIdentifier,
  generateStrongPassword,
  getDefaultModulesForRole,
  isSyntheticLoginEmail,
  normalizeEmail,
  resolveLoginEmail,
  ROLE_LABELS,
  validatePassword,
} from '../utils/accessControl';

interface UserAccessPanelProps {
  userAccessList: UserAccessRecord[];
  signedInUsers: AppUserProfile[];
  staff: StaffMember[];
  isGuestPreview: boolean;
  onSaveUserAccess: (input: UserAccessInput) => Promise<void>;
  onCreateUserWithCredentials?: (
    input: CreateUserCredentialsInput
  ) => Promise<{ ok: boolean; email?: string; error?: string }>;
  onSendPasswordReset?: (
    usernameOrEmail: string
  ) => Promise<{ ok: boolean; message: string }>;
  onToggleModule: (
    accessId: string,
    moduleKey: AccessModuleKey,
    enabled: boolean
  ) => Promise<void>;
  onToggleActive: (accessId: string, active: boolean) => Promise<void>;
  onUpdateRole: (accessId: string, role: UserRole) => Promise<void>;
  onDeleteUserAccess: (accessId: string) => Promise<void>;
  onToast: (message: string) => void;
}

function ToggleSwitch({
  checked,
  disabled,
  onChange,
  label,
  testId,
  compact = false,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
  label: string;
  testId?: string;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      data-testid={testId}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 ${
        compact ? 'h-5 w-9' : 'h-6 w-11'
      } ${
        disabled
          ? 'opacity-50 cursor-not-allowed'
          : 'cursor-pointer'
      } ${
        checked
          ? 'bg-emerald-600 dark:bg-emerald-500'
          : 'bg-slate-300 dark:bg-slate-700'
      }`}
    >
      <span
        className={`inline-block rounded-full bg-white shadow-xs transition-transform ${
          compact ? 'h-3.5 w-3.5' : 'h-4.5 w-4.5'
        } ${
          checked
            ? compact
              ? 'translate-x-4.5'
              : 'translate-x-5.5'
            : 'translate-x-1'
        }`}
      />
    </button>
  );
}

export function UserAccessPanel({
  userAccessList,
  signedInUsers,
  staff,
  isGuestPreview,
  onSaveUserAccess,
  onCreateUserWithCredentials,
  onSendPasswordReset,
  onToggleModule,
  onToggleActive,
  onUpdateRole,
  onDeleteUserAccess,
  onToast,
}: UserAccessPanelProps) {
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [initialPassword, setInitialPassword] = useState('');
  const [showInitialPassword, setShowInitialPassword] = useState(false);
  const [role, setRole] = useState<UserRole>('staff');
  const [staffId, setStaffId] = useState('');
  const [modules, setModules] = useState<ModulePermissions>(() =>
    getDefaultModulesForRole('staff')
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [createdNotice, setCreatedNotice] = useState<{
    displayName: string;
    identifier: string;
    isUsernameOnly: boolean;
  } | null>(null);
  const [copiedLogin, setCopiedLogin] = useState(false);
  const [resetBusyId, setResetBusyId] = useState<string | null>(null);

  const staffById = useMemo(() => {
    const map: Record<string, StaffMember> = {};
    for (const member of staff) map[member.id] = member;
    return map;
  }, [staff]);

  const pendingUsers = useMemo(() => {
    const knownEmails = new Set(userAccessList.map((r) => normalizeEmail(r.email)));
    return signedInUsers.filter((profile) => {
      const em = normalizeEmail(profile.email);
      return em !== ADMIN_EMAIL && !knownEmails.has(em);
    });
  }, [signedInUsers, userAccessList]);

  const filteredAccess = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return userAccessList;
    return userAccessList.filter((item) =>
      [item.displayName, item.email, item.role, staffById[item.staffId]?.name || '']
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [userAccessList, search, staffById]);

  const handleRoleChangeInForm = (nextRole: UserRole) => {
    setRole(nextRole);
    setModules(getDefaultModulesForRole(nextRole));
  };

  const resetForm = () => {
    setDisplayName('');
    setEmail('');
    setInitialPassword('');
    setShowInitialPassword(false);
    setRole('staff');
    setStaffId('');
    setModules(getDefaultModulesForRole('staff'));
    setFormError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const resolvedEmail = resolveLoginEmail(email);
    if (!resolvedEmail) {
      setFormError('Enter a valid username (3–40 letters/numbers) or email address.');
      return;
    }
    if (resolvedEmail === ADMIN_EMAIL) {
      setFormError('The primary admin account already has full access.');
      return;
    }
    const cleanName =
      displayName.trim() || formatLoginIdentifier(resolvedEmail);

    if (onCreateUserWithCredentials) {
      const pwErr = validatePassword(initialPassword);
      if (pwErr) {
        setFormError(pwErr);
        return;
      }
      setSaving(true);
      try {
        const res = await onCreateUserWithCredentials({
          displayName: cleanName,
          usernameOrEmail: email,
          password: initialPassword,
          role,
          staffId,
          modules: role === 'admin' ? getDefaultModulesForRole('admin') : modules,
        });
        if (!res.ok) {
          setFormError(res.error || 'Could not create login account.');
          return;
        }
        const finalEmail = res.email || resolvedEmail;
        const identifier = formatLoginIdentifier(finalEmail);
        setCreatedNotice({
          displayName: cleanName,
          identifier,
          isUsernameOnly: isSyntheticLoginEmail(finalEmail),
        });
        setCopiedLogin(false);
        onToast(`Created login for ${cleanName} (${identifier})`);
        resetForm();
        setFormOpen(false);
      } finally {
        setSaving(false);
      }
      return;
    }

    setSaving(true);
    try {
      await onSaveUserAccess({
        email: resolvedEmail,
        displayName: cleanName,
        role,
        active: true,
        staffId,
        modules: role === 'admin' ? getDefaultModulesForRole('admin') : modules,
      });
      onToast(`Saved access for ${formatLoginIdentifier(resolvedEmail)}`);
      resetForm();
      setFormOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleApprovePending = async (
    profile: AppUserProfile,
    presetRole: UserRole
  ) => {
    await onSaveUserAccess({
      email: profile.email,
      displayName: profile.displayName,
      role: presetRole,
      active: true,
      linkedUid: profile.uid,
      modules: getDefaultModulesForRole(presetRole),
    });
    onToast(`Approved ${profile.displayName} as ${ROLE_LABELS[presetRole]}`);
  };

  const activeUsersCount = userAccessList.filter((r) => r.active).length;

  return (
    <div className="space-y-6">
      {/* Header summary */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            User Access &amp; Module Permissions
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Control which staff members can sign in and turn each module on or off per user.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="grid grid-cols-3 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl divide-x divide-slate-100 dark:divide-slate-800/80 text-xs">
            <div className="px-3.5 py-2">
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                Active
              </span>
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {activeUsersCount + 1}
              </span>
            </div>
            <div className="px-3.5 py-2">
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                Pending
              </span>
              <span className="font-mono font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                {pendingUsers.length}
              </span>
            </div>
            <div className="px-3.5 py-2">
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                Modules
              </span>
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {ACCESS_MODULES.length}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (formOpen) {
                setFormOpen(false);
              } else {
                resetForm();
                setFormOpen(true);
              }
            }}
            data-testid="access-add-user-btn"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors shadow-xs whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add User
          </button>
        </div>
      </div>

      {/* How staff login works */}
      <div className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/60 rounded-2xl px-5 py-4 flex items-start gap-3.5">
        <Info className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed space-y-1">
          <p>
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              Username &amp; password required for all users:
            </span>{' '}
            Create each team member&apos;s login with a short username (e.g., <span className="font-mono text-xs">priya</span>) or real email address and an initial password. Passwords are created directly in Firebase Authentication and are never stored in plain text.
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Make sure <span className="font-medium">Email/Password</span> is enabled in Firebase Console &rarr; Authentication &rarr; Sign-in method. Real emails also support self-service password reset links.
            {isGuestPreview ? ' (Sign in as admin to create cloud accounts.)' : ''}
          </p>
        </div>
      </div>

      {/* One-time confirmation banner after creating a user (never displays or stores password) */}
      {createdNotice && (
        <div className="bg-emerald-50/80 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/70 rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <KeyRound className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm text-emerald-950 dark:text-emerald-100">
              <p className="font-semibold">
                Login account created for {createdNotice.displayName}
              </p>
              <p className="text-xs text-emerald-800 dark:text-emerald-300 mt-0.5">
                Username/Email:{' '}
                <span className="font-mono font-semibold">
                  {createdNotice.identifier}
                </span>{' '}
                — share the password you set with them privately. For security, the password is not saved here.
                {createdNotice.isUsernameOnly
                  ? ' (Short usernames cannot receive reset emails.)'
                  : ' (A verification email was sent if supported.)'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(createdNotice.identifier);
                  setCopiedLogin(true);
                  onToast('Copied login username/email');
                } catch {
                  onToast(createdNotice.identifier);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-900 dark:text-emerald-100 bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-700 rounded-lg hover:bg-emerald-100/60"
            >
              {copiedLogin ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedLogin ? 'Copied' : 'Copy Login'}
            </button>
            <button
              type="button"
              onClick={() => setCreatedNotice(null)}
              aria-label="Dismiss account notice"
              className="p-1.5 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Pending Google Sign-Ins */}
      {pendingUsers.length > 0 && (
        <div className="bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-amber-200/70 dark:border-amber-800/60 flex items-center gap-2.5">
            <UserCheck className="w-4 h-4 text-amber-700 dark:text-amber-400" />
            <h3 className="text-sm font-semibold text-amber-950 dark:text-amber-100">
              Waiting for Approval ({pendingUsers.length})
            </h3>
          </div>
          <div className="divide-y divide-amber-200/60 dark:divide-amber-800/50">
            {pendingUsers.map((profile) => (
              <div
                key={profile.uid}
                className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {profile.displayName}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {profile.email}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleApprovePending(profile, 'staff')}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors"
                  >
                    Approve as Staff
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApprovePending(profile, 'manager')}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors"
                  >
                    Approve as Manager
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add User Form */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          data-testid="access-user-form"
          className="bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-400/30 rounded-2xl p-6 shadow-xs space-y-5"
        >
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80 pb-3.5">
            <div className="flex items-center gap-2.5">
              <UserPlus className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Create User Login &amp; Module Access
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Assign a username or email, set an initial password, and pick the modules they can open.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              aria-label="Close add user form"
              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g., Priya Sharma"
                data-testid="access-name-input"
                className="w-full h-10 px-3.5 text-sm bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Username or Email *
              </label>
              <input
                type="text"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="priya or priya@firm.com"
                data-testid="access-email-input"
                className="w-full h-10 px-3.5 text-sm bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Use a real email if they should receive password reset links.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Initial Password *
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setInitialPassword(generateStrongPassword(12));
                    setShowInitialPassword(true);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <Sparkles className="w-3 h-3" />
                  Generate
                </button>
              </div>
              <div className="relative">
                <input
                  type={showInitialPassword ? 'text' : 'password'}
                  required={Boolean(onCreateUserWithCredentials)}
                  autoComplete="new-password"
                  value={initialPassword}
                  onChange={(e) => setInitialPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  data-testid="access-password-input"
                  className="w-full h-10 pl-3.5 pr-10 text-sm bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowInitialPassword((v) => !v)}
                  aria-label={showInitialPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  {showInitialPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Never stored in the database; share privately with the user.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Role Preset
              </label>
              <select
                value={role}
                onChange={(e) => handleRoleChangeInForm(e.target.value as UserRole)}
                data-testid="access-role-select"
                className="w-full h-10 px-3 text-sm bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
              >
                <option value="staff">Staff (Overview, Tasks, GPS)</option>
                <option value="manager">Manager (+ Payroll, Billing, Reports)</option>
                <option value="admin">Admin (Full Access)</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Link Staff Roster (Optional)
              </label>
              <select
                value={staffId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setStaffId(nextId);
                  if (nextId && !displayName.trim()) {
                    const matched = staffById[nextId];
                    if (matched) setDisplayName(matched.name);
                  }
                }}
                className="w-full h-10 px-3 text-sm bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
              >
                <option value="">Not linked</option>
                {staff.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name} ({member.designation})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Module Access ({countEnabledModules(modules)} of {ACCESS_MODULES.length} enabled)
              </span>
              {role === 'admin' && (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Admin role always includes every module
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {ACCESS_MODULES.map((mod) => {
                const enabled = role === 'admin' ? true : modules[mod.key];
                return (
                  <div
                    key={mod.key}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border transition-colors ${
                      enabled
                        ? 'bg-emerald-50/50 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-800/60'
                        : 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {mod.label}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {enabled ? 'Allowed' : 'Hidden'}
                      </p>
                    </div>
                    <ToggleSwitch
                      compact
                      checked={enabled}
                      disabled={role === 'admin'}
                      label={`Allow ${mod.label}`}
                      testId={`access-form-mod-${mod.key}`}
                      onChange={(next) =>
                        setModules((prev) => ({ ...prev, [mod.key]: next }))
                      }
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {formError && (
            <p className="text-xs font-medium text-red-600 dark:text-red-400">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              data-testid="access-save-user-btn"
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors disabled:opacity-60"
            >
              {saving ? 'Creating...' : 'Create User Login'}
            </button>
          </div>
        </form>
      )}

      {/* Module Access Matrix Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Module Access Matrix
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Flip any switch below to grant or remove access instantly.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, role..."
              className="w-full h-9 pl-9 pr-3 text-xs bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800/80 text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/60 dark:bg-slate-800/50">
                <th className="px-5 py-3 min-w-[200px]">User</th>
                <th className="px-3 py-3 whitespace-nowrap">Role</th>
                <th className="px-3 py-3 text-center whitespace-nowrap">Active</th>
                {ACCESS_MODULES.map((mod) => (
                  <th
                    key={mod.key}
                    className="px-2.5 py-3 text-center whitespace-nowrap"
                    title={mod.description}
                  >
                    {mod.shortLabel}
                  </th>
                ))}
                <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {/* Primary Owner Row (always protected) */}
              <tr className="bg-slate-50/35 dark:bg-slate-800/20">
                <td className="px-5 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        Primary Owner
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {ADMIN_EMAIL}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="px-3 py-3.5 font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                  Admin
                </td>
                <td className="px-3 py-3.5 text-center">
                  <ToggleSwitch
                    compact
                    checked
                    disabled
                    label="Primary owner always active"
                    onChange={() => {}}
                  />
                </td>
                {ACCESS_MODULES.map((mod) => (
                  <td key={mod.key} className="px-2.5 py-3.5 text-center">
                    <ToggleSwitch
                      compact
                      checked
                      disabled
                      label={`Primary owner has ${mod.label}`}
                      onChange={() => {}}
                    />
                  </td>
                ))}
                <td className="px-4 py-3.5 text-right text-[11px] text-slate-400 dark:text-slate-500">
                  Locked
                </td>
              </tr>

              {filteredAccess.map((rec) => {
                const isAdminRow = rec.role === 'admin';
                const linkedMember = rec.staffId ? staffById[rec.staffId] : null;
                return (
                  <tr
                    key={rec.id}
                    data-testid={`access-row-${rec.email}`}
                    className={`hover:bg-slate-50/60 dark:hover:bg-slate-800/45 transition-colors ${
                      !rec.active ? 'opacity-65' : ''
                    }`}
                  >
                    <td className="px-5 py-3.5">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {rec.displayName}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate font-mono">
                          {isSyntheticLoginEmail(rec.email)
                            ? `@${formatLoginIdentifier(rec.email)}`
                            : rec.email}
                        </p>
                        <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                          {rec.linkedUid ? 'Login account ready' : 'Awaiting first sign-in'}
                          {linkedMember ? ` · ${linkedMember.name}` : ''}
                        </p>
                      </div>
                    </td>

                    <td className="px-3 py-3.5 whitespace-nowrap">
                      <select
                        value={rec.role}
                        aria-label={`Role for ${rec.displayName}`}
                        onChange={async (e) => {
                          const nextRole = e.target.value as UserRole;
                          await onUpdateRole(rec.id, nextRole);
                          onToast(
                            `Updated ${rec.displayName} role to ${ROLE_LABELS[nextRole]}`
                          );
                        }}
                        className="h-8 px-2 text-xs bg-slate-50/70 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-blue-500"
                      >
                        <option value="staff">Staff</option>
                        <option value="manager">Manager</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>

                    <td className="px-3 py-3.5 text-center">
                      <ToggleSwitch
                        compact
                        checked={rec.active}
                        label={`Active status for ${rec.displayName}`}
                        testId={`access-active-${rec.email}`}
                        onChange={async (next) => {
                          await onToggleActive(rec.id, next);
                          onToast(
                            next
                              ? `Restored access for ${rec.displayName}`
                              : `Suspended access for ${rec.displayName}`
                          );
                        }}
                      />
                    </td>

                    {ACCESS_MODULES.map((mod) => {
                      const enabled = isAdminRow ? true : rec.modules[mod.key];
                      return (
                        <td key={mod.key} className="px-2.5 py-3.5 text-center">
                          <ToggleSwitch
                            compact
                            checked={enabled}
                            disabled={isAdminRow || !rec.active}
                            label={`${mod.label} access for ${rec.displayName}`}
                            testId={`access-toggle-${rec.email}-${mod.key}`}
                            onChange={async (next) => {
                              await onToggleModule(rec.id, mod.key, next);
                              onToast(
                                `${next ? 'Enabled' : 'Disabled'} ${mod.label} for ${rec.displayName}`
                              );
                            }}
                          />
                        </td>
                      );
                    })}

                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      {confirmDeleteId === rec.id ? (
                        <span className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteUserAccess(rec.id);
                              setConfirmDeleteId(null);
                              onToast(`Removed access for ${formatLoginIdentifier(rec.email)}`);
                            }}
                            className="px-2 py-1 text-[11px] font-medium text-white bg-red-600 hover:bg-red-700 rounded-md"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-1.5 py-1 text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white"
                          >
                            Cancel
                          </button>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          {onSendPasswordReset && !isSyntheticLoginEmail(rec.email) && (
                            <button
                              type="button"
                              disabled={resetBusyId === rec.id}
                              onClick={async () => {
                                setResetBusyId(rec.id);
                                try {
                                  const res = await onSendPasswordReset(rec.email);
                                  onToast(res.message);
                                } finally {
                                  setResetBusyId(null);
                                }
                              }}
                              title="Send password reset email"
                              aria-label={`Send password reset to ${rec.displayName}`}
                              className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/50 rounded-lg transition-colors disabled:opacity-50"
                            >
                              <Mail className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(rec.id)}
                            aria-label={`Remove ${rec.displayName}`}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}

              {filteredAccess.length === 0 && (
                <tr>
                  <td
                    colSpan={4 + ACCESS_MODULES.length}
                    className="px-6 py-10 text-center text-xs text-slate-500 dark:text-slate-400"
                  >
                    {userAccessList.length === 0
                      ? 'No additional users added yet. Click "Add User" above to invite a staff member or manager by Google email.'
                      : 'No users match your search.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
