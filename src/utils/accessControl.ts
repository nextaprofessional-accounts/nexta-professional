import {
  AccessModuleKey,
  EffectiveAccess,
  ModulePermissions,
  NavSection,
  UserAccessRecord,
  UserRole,
} from '../types';

export const ADMIN_EMAIL = 'nextaprofessional@gmail.com';

export interface AccessModuleMeta {
  key: AccessModuleKey;
  label: string;
  shortLabel: string;
  description: string;
}

export const ACCESS_MODULES: AccessModuleMeta[] = [
  {
    key: 'overview',
    label: 'Overview',
    shortLabel: 'Overview',
    description: 'Practice summary dashboard and daily alerts',
  },
  {
    key: 'tasks',
    label: 'Tasks & Duties',
    shortLabel: 'Tasks',
    description: 'View, update, and follow up on client accounting tasks',
  },
  {
    key: 'gps',
    label: 'Live GPS & Sites',
    shortLabel: 'GPS',
    description: 'Field site check-ins, geofence logs, and dispatch',
  },
  {
    key: 'payroll',
    label: 'Payroll & Perf',
    shortLabel: 'Payroll',
    description: 'Staff salaries, bonuses, overtime, and payslips',
  },
  {
    key: 'finance',
    label: 'Billing & Accounts',
    shortLabel: 'Billing',
    description: 'Bills, receivables, payables, P&L, and bank ledger',
  },
  {
    key: 'compliance',
    label: 'Tax & Compliance',
    shortLabel: 'Tax',
    description: 'Enable or disable GST, TDS, and filing settings',
  },
  {
    key: 'reports',
    label: 'Reports',
    shortLabel: 'Reports',
    description: 'Staff productivity, utilization, and CSV exports',
  },
  {
    key: 'setup',
    label: 'Practice Setup',
    shortLabel: 'Setup',
    description: 'Add or edit client sites, staff roster, and backups',
  },
];

export const ALL_MODULE_KEYS: AccessModuleKey[] = ACCESS_MODULES.map(
  (item) => item.key
);

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  manager: 'Manager',
  staff: 'Staff',
};

export const ROLE_DEFAULT_MODULES: Record<UserRole, ModulePermissions> = {
  admin: {
    overview: true,
    tasks: true,
    gps: true,
    payroll: true,
    finance: true,
    compliance: true,
    reports: true,
    setup: true,
  },
  manager: {
    overview: true,
    tasks: true,
    gps: true,
    payroll: true,
    finance: true,
    compliance: false,
    reports: true,
    setup: false,
  },
  staff: {
    overview: true,
    tasks: true,
    gps: true,
    payroll: false,
    finance: false,
    compliance: false,
    reports: false,
    setup: false,
  },
};

export const EMPTY_MODULE_PERMISSIONS: ModulePermissions = {
  overview: false,
  tasks: false,
  gps: false,
  payroll: false,
  finance: false,
  compliance: false,
  reports: false,
  setup: false,
};

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase().slice(0, 200);
}

export function isValidEmailFormat(raw: string): boolean {
  const email = normalizeEmail(raw);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export const SYNTHETIC_LOGIN_DOMAIN = 'nexta.login';

export function isValidUsername(raw: string): boolean {
  const cleaned = raw.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9._-]{2,39}$/.test(cleaned) && !cleaned.includes('..');
}

/**
 * Resolves either a real email address or a short username into a Firebase Auth email.
 * Real emails are normalized as-is; short usernames map to `<username>@nexta.login`.
 */
export function resolveLoginEmail(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  if (trimmed.includes('@')) {
    return isValidEmailFormat(trimmed) ? normalizeEmail(trimmed) : null;
  }
  return isValidUsername(trimmed)
    ? `${trimmed}@${SYNTHETIC_LOGIN_DOMAIN}`
    : null;
}

export function isSyntheticLoginEmail(raw: string): boolean {
  const email = normalizeEmail(raw);
  return email.endsWith(`@${SYNTHETIC_LOGIN_DOMAIN}`);
}

export function formatLoginIdentifier(raw: string): string {
  const email = normalizeEmail(raw);
  if (!email) return '';
  if (isSyntheticLoginEmail(email)) {
    return email.slice(0, -(SYNTHETIC_LOGIN_DOMAIN.length + 1));
  }
  return email;
}

export function validatePassword(password: string): string | null {
  if (!password || password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (password.length > 128) {
    return 'Password must be 128 characters or fewer.';
  }
  return null;
}

export function generateStrongPassword(length = 12): string {
  const safeLength = Math.max(8, Math.min(32, Math.floor(length)));
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%^&*';
  const all = upper + lower + digits + symbols;

  const getIndex = (max: number): number => {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] % max;
  };

  const chars = [
    upper[getIndex(upper.length)],
    lower[getIndex(lower.length)],
    digits[getIndex(digits.length)],
    symbols[getIndex(symbols.length)],
  ];
  while (chars.length < safeLength) {
    chars.push(all[getIndex(all.length)]);
  }
  // Fisher-Yates shuffle with CSPRNG
  for (let i = chars.length - 1; i > 0; i--) {
    const j = getIndex(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join('');
}

export function mapAuthErrorMessage(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
      ? err.code
      : '';
  const message =
    err instanceof Error ? err.message : typeof err === 'string' ? err : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect username/email or password. Please check and try again.';
    case 'auth/invalid-email':
      return 'Enter a valid username (3–40 letters/numbers) or email address.';
    case 'auth/email-already-in-use':
      return 'A login account with this username or email already exists.';
    case 'auth/weak-password':
      return 'Choose a stronger password (at least 8 characters).';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact the primary admin.';
    case 'auth/too-many-requests':
      return 'Too many failed attempts. Wait a minute and try again.';
    case 'auth/operation-not-allowed':
      return 'Username & password sign-in is not enabled yet in Firebase Console. Enable Authentication → Sign-in method → Email/Password.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized in Firebase Console → Authentication → Settings → Authorized domains.';
    case 'auth/requires-recent-login':
      return 'For security, enter your current password to confirm this change.';
    case 'auth/network-request-failed':
      return 'Network error. Check your internet connection and try again.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before completing login.';
    case 'auth/popup-blocked':
      return 'Pop-up was blocked by your browser. Allow pop-ups and try again.';
    default:
      if (message.includes('auth/operation-not-allowed')) {
        return 'Username & password sign-in is not enabled yet in Firebase Console. Enable Authentication → Sign-in method → Email/Password.';
      }
      return message || 'Unable to complete authentication. Please try again.';
  }
}

/**
 * Produces a deterministic, Firestore-safe document ID (^[a-zA-Z0-9_-]+$)
 * from a normalized email address.
 */
export function emailToAccessId(rawEmail: string): string {
  const email = normalizeEmail(rawEmail);
  const sanitized = email
    .replace(/@/g, '_at_')
    .replace(/\./g, '_dot_')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  return `acc_${(sanitized || 'user').slice(0, 110)}`;
}

export function getDefaultModulesForRole(role: UserRole): ModulePermissions {
  return { ...ROLE_DEFAULT_MODULES[role] };
}

export function sanitizeModulePermissions(
  raw?: Partial<Record<string, unknown>> | null,
  fallbackRole: UserRole = 'staff'
): ModulePermissions {
  const defaults = getDefaultModulesForRole(fallbackRole);
  const result: ModulePermissions = { ...EMPTY_MODULE_PERMISSIONS };
  for (const key of ALL_MODULE_KEYS) {
    result[key] =
      raw && typeof raw[key] === 'boolean' ? Boolean(raw[key]) : defaults[key];
  }
  return result;
}

export function sanitizeRole(raw: unknown): UserRole {
  if (raw === 'admin' || raw === 'manager' || raw === 'staff') return raw;
  return 'staff';
}

export function sanitizeUserAccessRecord(
  raw: Partial<UserAccessRecord> & { email: string },
  updatedBy = 'system'
): UserAccessRecord {
  const email = normalizeEmail(raw.email);
  const role = sanitizeRole(raw.role);
  const id =
    typeof raw.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(raw.id)
      ? raw.id
      : emailToAccessId(email);
  const fallbackName = email.split('@')[0] || 'Staff Member';
  return {
    id,
    email,
    displayName: (raw.displayName || fallbackName).trim().slice(0, 100) || fallbackName,
    role,
    active: typeof raw.active === 'boolean' ? raw.active : true,
    staffId:
      typeof raw.staffId === 'string'
        ? raw.staffId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120)
        : '',
    linkedUid:
      typeof raw.linkedUid === 'string'
        ? raw.linkedUid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120)
        : '',
    modules:
      role === 'admin'
        ? getDefaultModulesForRole('admin')
        : sanitizeModulePermissions(raw.modules, role),
    updatedBy:
      typeof raw.updatedBy === 'string' && raw.updatedBy.trim().length > 0
        ? raw.updatedBy.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120)
        : updatedBy.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120),
  };
}

export function countEnabledModules(modules: ModulePermissions): number {
  return ALL_MODULE_KEYS.filter((key) => modules[key]).length;
}

export function resolveEffectiveAccess(params: {
  isAuthenticated: boolean;
  userEmail: string | null;
  emailVerified?: boolean;
  userAccessRecord: UserAccessRecord | null;
  accessLoaded?: boolean;
}): EffectiveAccess {
  const {
    isAuthenticated,
    userEmail,
    emailVerified = false,
    userAccessRecord,
    accessLoaded = true,
  } = params;

  // Local guest preview mode (not signed in): keep workspace explorable as admin
  if (!isAuthenticated) {
    return {
      isGuestPreview: true,
      isAdmin: true,
      isPendingApproval: false,
      isSuspended: false,
      active: true,
      role: 'admin',
      modules: getDefaultModulesForRole('admin'),
      accessRecord: null,
    };
  }

  const normalized = normalizeEmail(userEmail || '');
  if (normalized === ADMIN_EMAIL && emailVerified) {
    return {
      isGuestPreview: false,
      isAdmin: true,
      isPendingApproval: false,
      isSuspended: false,
      active: true,
      role: 'admin',
      modules: getDefaultModulesForRole('admin'),
      accessRecord: userAccessRecord,
    };
  }

  // While loading initial access record, don't flash pending screen prematurely
  if (!accessLoaded) {
    return {
      isGuestPreview: false,
      isAdmin: false,
      isPendingApproval: false,
      isSuspended: false,
      active: false,
      role: 'staff',
      modules: { ...EMPTY_MODULE_PERMISSIONS },
      accessRecord: null,
    };
  }

  if (!userAccessRecord) {
    return {
      isGuestPreview: false,
      isAdmin: false,
      isPendingApproval: true,
      isSuspended: false,
      active: false,
      role: 'staff',
      modules: { ...EMPTY_MODULE_PERMISSIONS },
      accessRecord: null,
    };
  }

  if (!userAccessRecord.active) {
    return {
      isGuestPreview: false,
      isAdmin: false,
      isPendingApproval: false,
      isSuspended: true,
      active: false,
      role: userAccessRecord.role,
      modules: { ...EMPTY_MODULE_PERMISSIONS },
      accessRecord: userAccessRecord,
    };
  }

  const isAdmin = userAccessRecord.role === 'admin';
  const modules = isAdmin
    ? getDefaultModulesForRole('admin')
    : sanitizeModulePermissions(userAccessRecord.modules, userAccessRecord.role);

  return {
    isGuestPreview: false,
    isAdmin,
    isPendingApproval: false,
    isSuspended: false,
    active: true,
    role: userAccessRecord.role,
    modules,
    accessRecord: userAccessRecord,
  };
}

export function canAccessNav(
  section: NavSection,
  access: EffectiveAccess
): boolean {
  if (!access.active) return false;
  if (section === 'access') return access.isAdmin;
  if (access.isAdmin) return true;
  return Boolean(access.modules[section]);
}

export function getFirstAllowedNav(access: EffectiveAccess): NavSection {
  if (!access.active) return 'overview';
  for (const key of ALL_MODULE_KEYS) {
    if (canAccessNav(key, access)) return key;
  }
  return access.isAdmin ? 'access' : 'overview';
}

export function isStaffRoleLinkedToModules(
  access: EffectiveAccess,
  requiredModules: AccessModuleKey[]
): boolean {
  if (!access.active) return false;
  if (access.isAdmin) return true;
  return requiredModules.some((mod) => access.modules[mod]);
}
