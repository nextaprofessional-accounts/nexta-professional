import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  getProvisioningAuth,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  AccountingTask,
  AppUserProfile,
  BankAccountId,
  BankTransaction,
  BankTxType,
  ClientBudgetConfig,
  ClientInvoice,
  ClientSite,
  ComplianceConfig,
  DashboardNotification,
  DutyLog,
  AccessModuleKey,
  ExpenseCategory,
  ExpenseStatus,
  FinanceExpense,
  InvoiceStatus,
  InvoiceTemplate,
  JournalEntry,
  ModulePermissions,
  NotificationCategory,
  PaymentMode,
  PayrollPolicy,
  StaffMember,
  StaffPresenceStatus,
  TaskPriority,
  TaskStatus,
  UserAccessRecord,
  UserRole,
  WorkType,
} from '../types';
import {
  ADMIN_EMAIL,
  emailToAccessId,
  getDefaultModulesForRole,
  isSyntheticLoginEmail,
  mapAuthErrorMessage,
  normalizeEmail,
  resolveEffectiveAccess,
  resolveLoginEmail,
  sanitizeUserAccessRecord,
  validatePassword,
} from '../utils/accessControl';
import { formatCurrencyINR, verifyGeofence } from '../utils/calculations';
import {
  createDefaultComplianceConfig,
  sanitizeComplianceConfig,
} from '../utils/compliance';
import {
  BANK_ACCOUNT_META,
  calculateInvoiceTotals,
  getAccountNameByCode,
} from '../utils/finance';
import {
  createDefaultInvoiceTemplate,
  formatInvoiceNumber,
  sanitizeInvoiceTemplate,
} from '../utils/invoiceTemplate';
import {
  currentMonthKey,
  findLegacySeedRecords,
  SeedCollectionKey,
  todayIsoDate,
} from '../utils/seedDetection';

const USER_ACCESS_STORAGE_KEY = 'nexta_user_access_v1';
const COLLECTION_QUERY_LIMIT = 500;
const INVOICE_TEMPLATE_STORAGE_KEY = 'nexta_invoice_template_v1';
const COMPLIANCE_CONFIG_STORAGE_KEY = 'nexta_compliance_config_v1';

function loadLocalComplianceConfig(): ComplianceConfig {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(COMPLIANCE_CONFIG_STORAGE_KEY);
      if (raw) {
        return sanitizeComplianceConfig(JSON.parse(raw) as Partial<ComplianceConfig>, 'local');
      }
    }
  } catch {
    // Fall back to defaults
  }
  return createDefaultComplianceConfig('local');
}

function persistLocalComplianceConfig(cfg: ComplianceConfig): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(COMPLIANCE_CONFIG_STORAGE_KEY, JSON.stringify(cfg));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function loadLocalUserAccessList(): UserAccessRecord[] {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(USER_ACCESS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          return parsed
            .filter(
              (item): item is Partial<UserAccessRecord> & { email: string } =>
                Boolean(item && typeof item === 'object' && typeof (item as UserAccessRecord).email === 'string')
            )
            .map((item) => sanitizeUserAccessRecord(item, 'local'));
        }
      }
    }
  } catch {
    // Fall back to empty list
  }
  return [];
}

function persistLocalUserAccessList(list: UserAccessRecord[]): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(USER_ACCESS_STORAGE_KEY, JSON.stringify(list));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function loadLocalInvoiceTemplate(): InvoiceTemplate {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(INVOICE_TEMPLATE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<InvoiceTemplate>;
        return sanitizeInvoiceTemplate(parsed, 'local');
      }
    }
  } catch {
    // Fall back to clean defaults if localStorage is unavailable or invalid
  }
  return createDefaultInvoiceTemplate('local');
}

function persistLocalInvoiceTemplate(tpl: InvoiceTemplate): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(
        INVOICE_TEMPLATE_STORAGE_KEY,
        JSON.stringify(tpl)
      );
    }
  } catch {
    // Ignore storage quota errors silently
  }
}

function createDefaultPayrollPolicy(managerId = 'local'): PayrollPolicy {
  return {
    id: sanitizeId(`policy_${managerId.slice(0, 8)}`),
    monthKey: currentMonthKey(),
    overtimeThresholdHours: 40,
    overtimeMultiplier: 1.5,
    multiSiteAllowancePerSite: 350,
    bonusTierHighPct: 12,
    bonusTierMidPct: 6,
    managerId,
  };
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

function clampStr(val: string, max: number): string {
  return val.trim().slice(0, max);
}

export interface NewTaskInput {
  title: string;
  clientId: string;
  workType: WorkType;
  assigneeId: string;
  priority: TaskPriority;
  estimatedHours: number;
  dueDate: string;
}

export interface NewDutyLogInput {
  staffId: string;
  clientId: string;
  workDate: string;
  checkInTime: string;
  checkOutTime: string;
  hoursWorked: number;
  lat: number;
  lng: number;
  notes: string;
}

export interface NewInvoiceInput {
  clientId: string;
  billingMonth: string;
  workScope: string;
  billableHours: number;
  subtotal: number;
  gstRatePct: number;
  tdsRatePct: number;
  issueDate: string;
  dueDate: string;
  status: 'draft' | 'sent';
}

export interface NewExpenseInput {
  title: string;
  category: ExpenseCategory;
  staffId: string;
  clientId: string;
  expenseDate: string;
  amount: number;
  gstItcAmount: number;
  reimbursable: boolean;
  notes: string;
}

export interface NewJournalEntryInput {
  entryDate: string;
  narration: string;
  debitAccountCode: string;
  creditAccountCode: string;
  amount: number;
  clientId: string;
}

export interface NewBankTxInput {
  accountId: BankAccountId;
  txDate: string;
  txType: BankTxType;
  amount: number;
  counterparty: string;
  category: string;
  paymentMode: PaymentMode;
  referenceNumber: string;
  notes: string;
}

export interface EditTaskInput {
  title: string;
  clientId: string;
  workType: WorkType;
  assigneeId: string;
  priority: TaskPriority;
  status: TaskStatus;
  progress: number;
  estimatedHours: number;
  loggedHours: number;
  qualityScore: number;
  dueDate: string;
}

export interface EditDutyLogInput {
  clientId: string;
  workDate: string;
  checkInTime: string;
  checkOutTime: string;
  hoursWorked: number;
  notes: string;
}

export interface EditInvoiceInput {
  clientId: string;
  billingMonth: string;
  workScope: string;
  billableHours: number;
  subtotal: number;
  gstRatePct: number;
  tdsRatePct: number;
  issueDate: string;
  dueDate: string;
  status: InvoiceStatus;
}

export interface EditExpenseInput {
  title: string;
  category: ExpenseCategory;
  staffId: string;
  clientId: string;
  expenseDate: string;
  amount: number;
  gstItcAmount: number;
  reimbursable: boolean;
  status: ExpenseStatus;
  notes: string;
}

export interface EditJournalEntryInput {
  entryDate: string;
  narration: string;
  debitAccountCode: string;
  creditAccountCode: string;
  amount: number;
  clientId: string;
}

export interface EditBankTxInput {
  accountId: BankAccountId;
  txDate: string;
  txType: BankTxType;
  amount: number;
  counterparty: string;
  category: string;
  paymentMode: PaymentMode;
  referenceNumber: string;
  reconciled: boolean;
  notes: string;
}

export interface StaffInput {
  name: string;
  designation: string;
  department: string;
  baseSalary: number;
  hourlyRate: number;
  status: StaffPresenceStatus;
  currentSiteId?: string;
}

export interface ClientSiteInput {
  name: string;
  siteCode: string;
  workCategory: WorkType;
  workCategories?: WorkType[];
  agreedAmount?: number;
  city: string;
  address: string;
  lat: number;
  lng: number;
  geofenceRadiusMeters: number;
}

export interface UserAccessInput {
  email: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  staffId?: string;
  linkedUid?: string;
  modules: ModulePermissions;
}

export interface CreateUserCredentialsInput {
  displayName: string;
  usernameOrEmail: string;
  password: string;
  role: UserRole;
  staffId?: string;
  modules: ModulePermissions;
}

export function useNextaWorkspace() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [cloudLoaded, setCloudLoaded] = useState(false);

  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [clients, setClients] = useState<ClientSite[]>([]);
  const [tasks, setTasks] = useState<AccountingTask[]>([]);
  const [dutyLogs, setDutyLogs] = useState<DutyLog[]>([]);
  const [invoices, setInvoices] = useState<ClientInvoice[]>([]);
  const [expenses, setExpenses] = useState<FinanceExpense[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [bankTransactions, setBankTransactions] = useState<BankTransaction[]>([]);
  const [clientBudgets, setClientBudgets] = useState<ClientBudgetConfig[]>([]);
  const [notifications, setNotifications] = useState<DashboardNotification[]>([]);
  const [payrollPolicy, setPayrollPolicy] = useState<PayrollPolicy>(() =>
    createDefaultPayrollPolicy('local')
  );
  const [invoiceTemplate, setInvoiceTemplate] = useState<InvoiceTemplate>(() =>
    loadLocalInvoiceTemplate()
  );
  const [complianceConfig, setComplianceConfig] = useState<ComplianceConfig>(() =>
    loadLocalComplianceConfig()
  );
  const [userAccessList, setUserAccessList] = useState<UserAccessRecord[]>(() =>
    loadLocalUserAccessList()
  );
  const [signedInUsers, setSignedInUsers] = useState<AppUserProfile[]>([]);
  const [currentUserAccess, setCurrentUserAccess] = useState<UserAccessRecord | null>(null);
  const [currentUserPermissionDoc, setCurrentUserPermissionDoc] = useState<{
    uid: string;
    role: UserRole;
    active: boolean;
    modules: ModulePermissions;
  } | null>(null);
  const [accessLoaded, setAccessLoaded] = useState(false);

  // Track Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (!currentUser) {
        setCloudLoaded(false);
        setAccessLoaded(false);
        setCurrentUserAccess(null);
        setCurrentUserPermissionDoc(null);
        setSignedInUsers([]);
        setUserAccessList(loadLocalUserAccessList());
      }
    });
    return () => unsubscribe();
  }, []);

  // Ensure user profile & default payroll policy exist without EVER writing test data
  // or overwriting existing user records.
  const ensureUserAndPolicyInitialized = useCallback(async (currentUser: User) => {
    const uid = sanitizeId(currentUser.uid);
    const isBootstrapped =
      currentUser.email === ADMIN_EMAIL && currentUser.emailVerified;

    try {
      const userRef = doc(db, 'users', uid);
      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) {
        await setDoc(userRef, {
          uid,
          email: clampStr(currentUser.email || 'user@nextaprofessional.com', 200),
          displayName: clampStr(
            currentUser.displayName || 'Nexta Manager',
            100
          ),
          role: isBootstrapped ? 'admin' : 'staff',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Safe to proceed if profile already exists under restricted rule
    }

    try {
      const policyId = sanitizeId(`policy_${uid.slice(0, 8)}`);
      const policyRef = doc(db, 'payrollSettings', policyId);
      const policySnap = await getDoc(policyRef);
      if (!policySnap.exists()) {
        const defaults = createDefaultPayrollPolicy(uid);
        await setDoc(policyRef, {
          ...defaults,
          id: policyId,
          managerId: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Safe to proceed; updatePayrollPolicy handles lazy creation if needed
    }
  }, []);

  // Effective permissions for the active session (guest preview, bootstrapped admin, or approved member)
  const effectiveAccess = useMemo(() => {
    const mergedRecord: UserAccessRecord | null = currentUserPermissionDoc
      ? sanitizeUserAccessRecord({
          id: currentUserAccess?.id || emailToAccessId(user?.email || 'user@firm.com'),
          email: currentUserAccess?.email || user?.email || 'user@firm.com',
          displayName: currentUserAccess?.displayName || user?.displayName || 'Team Member',
          role: currentUserPermissionDoc.role,
          active: currentUserPermissionDoc.active,
          staffId: currentUserAccess?.staffId || '',
          linkedUid: currentUserPermissionDoc.uid,
          modules: currentUserPermissionDoc.modules,
          updatedBy: currentUserAccess?.updatedBy || 'admin',
        })
      : currentUserAccess;

    return resolveEffectiveAccess({
      isAuthenticated: Boolean(user),
      userEmail: user?.email || null,
      emailVerified: Boolean(user?.emailVerified),
      userAccessRecord: mergedRecord,
      accessLoaded,
    });
  }, [user, currentUserAccess, currentUserPermissionDoc, accessLoaded]);

  // Step 1: Initialize user profile & subscribe to access control docs
  useEffect(() => {
    if (!authReady || !user) return;
    const uid = sanitizeId(user.uid);
    const normalizedEmail = normalizeEmail(user.email || '');
    const isBootstrapped = normalizedEmail === ADMIN_EMAIL && user.emailVerified;

    let cancelled = false;
    const unsubs: Array<() => void> = [];
    setAccessLoaded(false);

    ensureUserAndPolicyInitialized(user)
      .then(() => {
        if (cancelled) return;

        if (isBootstrapped) {
          setAccessLoaded(true);
          unsubs.push(
            onSnapshot(
              query(collection(db, 'userAccess'), limit(COLLECTION_QUERY_LIMIT)),
              (snap) => {
                const items = snap.docs
                  .map((d) =>
                    sanitizeUserAccessRecord(
                      d.data() as Partial<UserAccessRecord> & { email: string },
                      uid
                    )
                  )
                  .sort((a, b) => a.displayName.localeCompare(b.displayName));
                setUserAccessList(items);
              },
              (err) => handleFirestoreError(err, OperationType.LIST, 'userAccess')
            )
          );
          unsubs.push(
            onSnapshot(
              query(collection(db, 'users'), limit(COLLECTION_QUERY_LIMIT)),
              (snap) => {
                const profiles = snap.docs
                  .map((d) => {
                    const data = d.data();
                    return {
                      uid: String(data.uid || d.id),
                      email: normalizeEmail(String(data.email || '')),
                      displayName: String(data.displayName || 'Team Member'),
                      role: (data.role || 'staff') as UserRole,
                    } as AppUserProfile;
                  })
                  .filter((p) => p.email.length > 0);
                setSignedInUsers(profiles);
              },
              (err) => handleFirestoreError(err, OperationType.LIST, 'users')
            )
          );
        } else {
          // Non-admin user: read their own access record by linkedUid (works for Email/Password
          // users immediately before verification) or by verified email for Google invites.
          let gotAccess = false;
          let gotPerm = false;
          const markLoaded = () => {
            if (gotAccess && gotPerm) setAccessLoaded(true);
          };

          const accessQuery = user.emailVerified && normalizedEmail
            ? query(
                collection(db, 'userAccess'),
                where('email', '==', normalizedEmail),
                limit(5)
              )
            : query(
                collection(db, 'userAccess'),
                where('linkedUid', '==', uid),
                limit(5)
              );

          unsubs.push(
            onSnapshot(
              accessQuery,
              (snap) => {
                if (!snap.empty) {
                  const data = snap.docs[0].data() as Partial<UserAccessRecord> & { email: string };
                  setCurrentUserAccess(sanitizeUserAccessRecord(data));
                } else {
                  setCurrentUserAccess(null);
                }
                gotAccess = true;
                markLoaded();
              },
              () => {
                setCurrentUserAccess(null);
                gotAccess = true;
                markLoaded();
              }
            )
          );

          unsubs.push(
            onSnapshot(
              doc(db, 'userPermissions', uid),
              (snap) => {
                if (snap.exists()) {
                  const data = snap.data();
                  setCurrentUserPermissionDoc({
                    uid,
                    role: (data.role || 'staff') as UserRole,
                    active: Boolean(data.active),
                    modules: data.modules as ModulePermissions,
                  });
                } else {
                  setCurrentUserPermissionDoc(null);
                }
                gotPerm = true;
                markLoaded();
              },
              () => {
                setCurrentUserPermissionDoc(null);
                gotPerm = true;
                markLoaded();
              }
            )
          );
        }
      })
      .catch((err) => {
        console.error('Access setup error:', err);
        setAccessLoaded(true);
      });

    return () => {
      cancelled = true;
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, ensureUserAndPolicyInitialized]);

  // Step 2: Live Firestore subscriptions scoped to granted modules (no PERMISSION_DENIED noise!)
  useEffect(() => {
    if (!authReady || !user) return;
    if (!effectiveAccess.active) {
      setSyncingCloud(false);
      return;
    }

    const uid = sanitizeId(user.uid);
    const isBootstrapped =
      normalizeEmail(user.email || '') === ADMIN_EMAIL && user.emailVerified;
    const isFullAdmin = effectiveAccess.isAdmin;
    const mods = effectiveAccess.modules;
    const hasServerPerm = Boolean(currentUserPermissionDoc && currentUserPermissionDoc.active);
    const useSharedQuery = isBootstrapped || isFullAdmin || hasServerPerm;

    const unsubs: Array<() => void> = [];
    setSyncingCloud(true);

    // Core staff & clients lookup (readable by all active team members)
    const qStaff = useSharedQuery
      ? query(collection(db, 'staff'), limit(COLLECTION_QUERY_LIMIT))
      : query(collection(db, 'staff'), where('ownerId', '==', uid), limit(COLLECTION_QUERY_LIMIT));
    const qClients = useSharedQuery
      ? query(collection(db, 'clients'), limit(COLLECTION_QUERY_LIMIT))
      : query(collection(db, 'clients'), where('managerId', '==', uid), limit(COLLECTION_QUERY_LIMIT));
    const qNotifs = isBootstrapped
      ? query(collection(db, 'notifications'), limit(COLLECTION_QUERY_LIMIT))
      : query(
          collection(db, 'notifications'),
          where('recipientUid', '==', uid),
          limit(COLLECTION_QUERY_LIMIT)
        );

    unsubs.push(
      onSnapshot(
        qStaff,
        (snap) => {
          setStaff(snap.docs.map((d) => d.data() as StaffMember));
          setCloudLoaded(true);
          setSyncingCloud(false);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'staff')
      )
    );
    unsubs.push(
      onSnapshot(
        qClients,
        (snap) => {
          setClients(snap.docs.map((d) => d.data() as ClientSite));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'clients')
      )
    );
    unsubs.push(
      onSnapshot(
        qNotifs,
        (snap) => {
          setNotifications(
            snap.docs.map((d) => {
              const raw = d.data();
              return {
                id: raw.id,
                recipientUid: raw.recipientUid,
                title: raw.title,
                message: raw.message,
                category: raw.category as NotificationCategory,
                isRead: Boolean(raw.isRead),
                relatedSite: raw.relatedSite || '',
                timestampLabel: 'Live sync',
              };
            })
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
      )
    );

    if (isFullAdmin || mods.tasks || mods.overview || mods.payroll || mods.reports) {
      const qTasks = useSharedQuery
        ? query(collection(db, 'tasks'), limit(COLLECTION_QUERY_LIMIT))
        : query(collection(db, 'tasks'), where('managerId', '==', uid), limit(COLLECTION_QUERY_LIMIT));
      unsubs.push(
        onSnapshot(
          qTasks,
          (snap) => setTasks(snap.docs.map((d) => d.data() as AccountingTask)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'tasks')
        )
      );
    }

    if (isFullAdmin || mods.gps || mods.overview || mods.payroll || mods.finance || mods.reports) {
      const qLogs = useSharedQuery
        ? query(collection(db, 'dutyLogs'), limit(COLLECTION_QUERY_LIMIT))
        : query(collection(db, 'dutyLogs'), where('managerId', '==', uid), limit(COLLECTION_QUERY_LIMIT));
      unsubs.push(
        onSnapshot(
          qLogs,
          (snap) => setDutyLogs(snap.docs.map((d) => d.data() as DutyLog)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'dutyLogs')
        )
      );
    }

    if (isFullAdmin || mods.payroll || mods.overview || mods.finance || mods.reports) {
      const qPolicy = useSharedQuery
        ? query(collection(db, 'payrollSettings'), limit(20))
        : query(collection(db, 'payrollSettings'), where('managerId', '==', uid), limit(20));
      unsubs.push(
        onSnapshot(
          qPolicy,
          (snap) => {
            if (!snap.empty) {
              setPayrollPolicy(snap.docs[0].data() as PayrollPolicy);
            } else {
              setPayrollPolicy(createDefaultPayrollPolicy(uid));
            }
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'payrollSettings')
        )
      );
    }

    if (isFullAdmin || mods.finance || mods.overview) {
      const qInvoices = useSharedQuery
        ? query(collection(db, 'invoices'), limit(COLLECTION_QUERY_LIMIT))
        : query(collection(db, 'invoices'), where('managerId', '==', uid), limit(COLLECTION_QUERY_LIMIT));
      const qExpenses = useSharedQuery
        ? query(collection(db, 'expenses'), limit(COLLECTION_QUERY_LIMIT))
        : query(collection(db, 'expenses'), where('managerId', '==', uid), limit(COLLECTION_QUERY_LIMIT));
      unsubs.push(
        onSnapshot(
          qInvoices,
          (snap) => setInvoices(snap.docs.map((d) => d.data() as ClientInvoice)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'invoices')
        )
      );
      unsubs.push(
        onSnapshot(
          qExpenses,
          (snap) => setExpenses(snap.docs.map((d) => d.data() as FinanceExpense)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'expenses')
        )
      );
    }

    if (isFullAdmin || mods.finance) {
      const qJournals = useSharedQuery
        ? query(collection(db, 'journalEntries'), limit(COLLECTION_QUERY_LIMIT))
        : query(collection(db, 'journalEntries'), where('managerId', '==', uid), limit(COLLECTION_QUERY_LIMIT));
      const qBankTxs = useSharedQuery
        ? query(collection(db, 'bankTransactions'), limit(COLLECTION_QUERY_LIMIT))
        : query(collection(db, 'bankTransactions'), where('managerId', '==', uid), limit(COLLECTION_QUERY_LIMIT));
      const qBudgets = useSharedQuery
        ? query(collection(db, 'clientBudgets'), limit(COLLECTION_QUERY_LIMIT))
        : query(collection(db, 'clientBudgets'), where('managerId', '==', uid), limit(COLLECTION_QUERY_LIMIT));
      const qInvoiceTemplates = useSharedQuery
        ? query(collection(db, 'invoiceTemplates'), limit(10))
        : query(collection(db, 'invoiceTemplates'), where('managerId', '==', uid), limit(10));

      unsubs.push(
        onSnapshot(
          qJournals,
          (snap) =>
            setJournalEntries(
              snap.docs.map((d) => ({
                ...(d.data() as JournalEntry),
                isSystemGenerated: false,
              }))
            ),
          (err) => handleFirestoreError(err, OperationType.LIST, 'journalEntries')
        )
      );
      unsubs.push(
        onSnapshot(
          qBankTxs,
          (snap) => setBankTransactions(snap.docs.map((d) => d.data() as BankTransaction)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'bankTransactions')
        )
      );
      unsubs.push(
        onSnapshot(
          qBudgets,
          (snap) => setClientBudgets(snap.docs.map((d) => d.data() as ClientBudgetConfig)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'clientBudgets')
        )
      );
      unsubs.push(
        onSnapshot(
          qInvoiceTemplates,
          (snap) => {
            if (!snap.empty) {
              const docData = snap.docs[0].data() as Partial<InvoiceTemplate>;
              const sanitized = sanitizeInvoiceTemplate(docData, uid);
              setInvoiceTemplate(sanitized);
              persistLocalInvoiceTemplate(sanitized);
            }
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'invoiceTemplates')
        )
      );
    }

    if (isFullAdmin || mods.compliance || mods.finance || mods.overview) {
      const qComplianceConfigs = useSharedQuery
        ? query(collection(db, 'complianceConfigs'), limit(5))
        : query(collection(db, 'complianceConfigs'), where('managerId', '==', uid), limit(5));
      unsubs.push(
        onSnapshot(
          qComplianceConfigs,
          (snap) => {
            if (!snap.empty) {
              const docData = snap.docs[0].data() as Partial<ComplianceConfig>;
              const sanitized = sanitizeComplianceConfig(docData, uid);
              setComplianceConfig(sanitized);
              persistLocalComplianceConfig(sanitized);
            }
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'complianceConfigs')
        )
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, effectiveAccess, currentUserPermissionDoc]);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(mapAuthErrorMessage(err));
    }
  }, []);

  const signInWithCredentials = useCallback(
    async (usernameOrEmail: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      setAuthError(null);
      const loginEmail = resolveLoginEmail(usernameOrEmail);
      if (!loginEmail) {
        const msg = 'Enter a valid username (3–40 letters/numbers) or email address.';
        setAuthError(msg);
        return { ok: false, error: msg };
      }
      if (!password) {
        const msg = 'Enter your password to sign in.';
        setAuthError(msg);
        return { ok: false, error: msg };
      }
      try {
        await signInWithEmailAndPassword(auth, loginEmail, password);
        return { ok: true };
      } catch (err) {
        const msg = mapAuthErrorMessage(err);
        setAuthError(msg);
        return { ok: false, error: msg };
      }
    },
    []
  );

  const sendPasswordReset = useCallback(
    async (usernameOrEmail: string): Promise<{ ok: boolean; message: string }> => {
      const loginEmail = resolveLoginEmail(usernameOrEmail);
      if (!loginEmail) {
        return {
          ok: false,
          message: 'Enter a valid email address to receive a reset link.',
        };
      }
      if (isSyntheticLoginEmail(loginEmail)) {
        return {
          ok: false,
          message:
            'This account uses a short username without a real inbox. Ask the primary admin to update or recreate the password.',
        };
      }
      try {
        await sendPasswordResetEmail(auth, loginEmail);
        return {
          ok: true,
          message: `Password reset link sent to ${loginEmail}. Check your inbox and spam folder.`,
        };
      } catch (err) {
        return { ok: false, message: mapAuthErrorMessage(err) };
      }
    },
    []
  );

  const changeOwnPassword = useCallback(
    async (
      currentPassword: string,
      newPassword: string
    ): Promise<{ ok: boolean; message: string }> => {
      const activeUser = auth.currentUser;
      if (!activeUser || !activeUser.email) {
        return { ok: false, message: 'You must be signed in to change your password.' };
      }
      const hasPassword = activeUser.providerData.some(
        (p) => p.providerId === 'password'
      );
      if (!hasPassword) {
        return {
          ok: false,
          message: 'Your account uses Google Sign-In. Manage your password in your Google Account settings.',
        };
      }
      if (!currentPassword) {
        return { ok: false, message: 'Enter your current password.' };
      }
      const pwError = validatePassword(newPassword);
      if (pwError) {
        return { ok: false, message: pwError };
      }
      try {
        const cred = EmailAuthProvider.credential(activeUser.email, currentPassword);
        await reauthenticateWithCredential(activeUser, cred);
        await updatePassword(activeUser, newPassword);
        return { ok: true, message: 'Your password has been updated.' };
      } catch (err) {
        return { ok: false, message: mapAuthErrorMessage(err) };
      }
    },
    []
  );

  const logout = useCallback(async () => {
    await signOut(auth);
    // Clear in-memory view only; never touch Firestore or reload test data
    setCloudLoaded(false);
    setStaff([]);
    setClients([]);
    setTasks([]);
    setDutyLogs([]);
    setInvoices([]);
    setExpenses([]);
    setJournalEntries([]);
    setBankTransactions([]);
    setClientBudgets([]);
    setNotifications([]);
    setPayrollPolicy(createDefaultPayrollPolicy('local'));
    setInvoiceTemplate(loadLocalInvoiceTemplate());
    setComplianceConfig(loadLocalComplianceConfig());
  }, []);

  const pushNotification = useCallback(
    async (
      title: string,
      message: string,
      category: NotificationCategory,
      relatedSite: string
    ) => {
      const id = sanitizeId(`notif_${Date.now()}`);
      const recipientUid = user ? sanitizeId(user.uid) : 'mgr_nexta';
      const nextItem: DashboardNotification = {
        id,
        recipientUid,
        title: clampStr(title, 120),
        message: clampStr(message, 320),
        category,
        isRead: false,
        relatedSite: clampStr(relatedSite, 120),
        timestampLabel: 'Just now',
      };

      setNotifications((prev) => [nextItem, ...prev]);

      if (user) {
        try {
          await setDoc(doc(db, 'notifications', id), {
            id,
            recipientUid,
            title: nextItem.title,
            message: nextItem.message,
            category: nextItem.category,
            isRead: false,
            relatedSite: nextItem.relatedSite,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.CREATE,
            `notifications/${id}`
          );
        }
      }
    },
    [user]
  );

  const addTask = useCallback(
    async (input: NewTaskInput) => {
      const client = clients.find((c) => c.id === input.clientId);
      const assignee = staff.find((s) => s.id === input.assigneeId);
      if (!client || !assignee) return;

      const id = sanitizeId(`task_${Date.now()}`);
      const managerId = user ? sanitizeId(user.uid) : 'mgr_nexta';
      const newTask: AccountingTask = {
        id,
        title: clampStr(input.title, 160),
        clientId: client.id,
        clientName: clampStr(client.name, 120),
        workType: input.workType,
        assigneeId: assignee.id,
        assigneeUid: assignee.ownerId,
        assigneeName: clampStr(assignee.name, 100),
        status: 'todo',
        progress: 0,
        priority: input.priority,
        estimatedHours: Math.max(0.5, Math.min(500, input.estimatedHours)),
        loggedHours: 0,
        qualityScore: 92,
        dueDate: clampStr(input.dueDate, 32),
        managerId,
      };

      setTasks((prev) => [newTask, ...prev]);

      if (user) {
        try {
          await setDoc(doc(db, 'tasks', id), {
            ...newTask,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `tasks/${id}`);
        }
      }

      await pushNotification(
        'New Accounting Duty Assigned',
        `${assignee.name} assigned "${newTask.title}" (${newTask.workType}) at ${client.name}.`,
        'task_update',
        client.name
      );
    },
    [clients, staff, user, pushNotification]
  );

  const updateTaskProgress = useCallback(
    async (
      taskId: string,
      updates: { status?: TaskStatus; progress?: number; loggedHours?: number }
    ) => {
      const existingTask = tasks.find((t) => t.id === taskId);
      if (!existingTask) return;

      const nextStatus = updates.status ?? existingTask.status;
      const nextProgress =
        nextStatus === 'completed'
          ? 100
          : updates.progress !== undefined
            ? Math.max(0, Math.min(100, Math.round(updates.progress)))
            : existingTask.progress;
      const nextLoggedHours =
        updates.loggedHours !== undefined
          ? Math.max(0, Math.min(500, updates.loggedHours))
          : nextStatus === 'completed' &&
              existingTask.loggedHours < existingTask.estimatedHours
            ? existingTask.estimatedHours
            : existingTask.loggedHours;

      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                status: nextStatus,
                progress: nextProgress,
                loggedHours: nextLoggedHours,
              }
            : t
        )
      );

      if (user) {
        try {
          await updateDoc(doc(db, 'tasks', taskId), {
            status: nextStatus,
            progress: nextProgress,
            loggedHours: nextLoggedHours,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `tasks/${taskId}`);
        }
      }

      if (nextStatus !== existingTask.status) {
        const statusLabel =
          nextStatus === 'completed'
            ? 'Completed'
            : nextStatus === 'review'
              ? 'Under Review'
              : nextStatus === 'in_progress'
                ? 'In Progress'
                : 'To Do';
        await pushNotification(
          `Task Moved to ${statusLabel}`,
          `"${existingTask.title}" for ${existingTask.clientName} updated by ${existingTask.assigneeName} (${nextProgress}%).`,
          'task_update',
          existingTask.clientName
        );
      }
    },
    [tasks, user, pushNotification]
  );

  const reassignTask = useCallback(
    async (taskId: string, newAssigneeId: string, newClientId?: string) => {
      const existingTask = tasks.find((t) => t.id === taskId);
      const assignee = staff.find((s) => s.id === newAssigneeId);
      const client = clients.find(
        (c) => c.id === (newClientId || existingTask?.clientId)
      );
      if (!existingTask || !assignee || !client) return;

      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                assigneeId: assignee.id,
                assigneeUid: assignee.ownerId,
                assigneeName: assignee.name,
                clientId: client.id,
                clientName: client.name,
              }
            : t
        )
      );

      if (user) {
        try {
          await updateDoc(doc(db, 'tasks', taskId), {
            assigneeId: assignee.id,
            assigneeUid: assignee.ownerId,
            assigneeName: clampStr(assignee.name, 100),
            clientId: client.id,
            clientName: clampStr(client.name, 120),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `tasks/${taskId}`);
        }
      }

      await pushNotification(
        'Task Reallocated',
        `"${existingTask.title}" reassigned to ${assignee.name} at ${client.name}.`,
        'reallocation',
        client.name
      );
    },
    [tasks, staff, clients, user, pushNotification]
  );

  const logGpsShift = useCallback(
    async (input: NewDutyLogInput) => {
      const member = staff.find((s) => s.id === input.staffId);
      const client = clients.find((c) => c.id === input.clientId);
      if (!member || !client) return;

      const geofence = verifyGeofence(input.lat, input.lng, client);
      const id = sanitizeId(`log_${Date.now()}`);
      const managerId = user ? sanitizeId(user.uid) : 'mgr_nexta';

      const newLog: DutyLog = {
        id,
        staffId: member.id,
        staffUid: member.ownerId,
        staffName: clampStr(member.name, 100),
        clientId: client.id,
        clientName: clampStr(client.name, 120),
        workDate: clampStr(input.workDate, 16),
        checkInTime: clampStr(input.checkInTime, 16),
        checkOutTime: clampStr(input.checkOutTime, 16),
        hoursWorked: Math.max(0.25, Math.min(24, Number(input.hoursWorked))),
        lat: Number(input.lat.toFixed(6)),
        lng: Number(input.lng.toFixed(6)),
        geofenceVerified: geofence.verified,
        distanceMeters: geofence.distanceMeters,
        notes: clampStr(input.notes, 300),
        managerId,
      };

      setDutyLogs((prev) => [newLog, ...prev]);
      setStaff((prev) =>
        prev.map((s) =>
          s.id === member.id
            ? {
                ...s,
                status: 'on-site',
                currentSiteId: client.id,
                currentLat: newLog.lat,
                currentLng: newLog.lng,
                lastCheckInAt: newLog.checkInTime,
              }
            : s
        )
      );

      if (user) {
        try {
          await setDoc(doc(db, 'dutyLogs', id), {
            ...newLog,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await updateDoc(doc(db, 'staff', member.id), {
            status: 'on-site',
            currentSiteId: client.id,
            currentLat: newLog.lat,
            currentLng: newLog.lng,
            lastCheckInAt: newLog.checkInTime,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `dutyLogs/${id}`);
        }
      }

      await pushNotification(
        geofence.verified
          ? 'GPS Site Check-In Verified'
          : 'Off-Site GPS Check-In Flagged',
        `${member.name} logged ${newLog.hoursWorked}h at ${client.name} (${geofence.distanceMeters}m from site pin).`,
        'gps_checkin',
        client.name
      );
    },
    [staff, clients, user, pushNotification]
  );

  const reallocateStaffSite = useCallback(
    async (staffId: string, newClientId: string, status: StaffMember['status']) => {
      const member = staff.find((s) => s.id === staffId);
      const client = clients.find((c) => c.id === newClientId);
      if (!member || !client) return;

      const timeLabel = new Date().toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      });

      setStaff((prev) =>
        prev.map((s) =>
          s.id === staffId
            ? {
                ...s,
                currentSiteId: client.id,
                currentLat: client.lat,
                currentLng: client.lng,
                status,
                lastCheckInAt: timeLabel,
              }
            : s
        )
      );

      if (user) {
        try {
          await updateDoc(doc(db, 'staff', staffId), {
            currentSiteId: client.id,
            currentLat: client.lat,
            currentLng: client.lng,
            status,
            lastCheckInAt: timeLabel,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `staff/${staffId}`);
        }
      }

      await pushNotification(
        'Site Schedule Reallocated',
        `${member.name} reallocated to ${client.name} (${client.siteCode}) — status set to ${status}.`,
        'reallocation',
        client.name
      );
    },
    [staff, clients, user, pushNotification]
  );

  const updatePayrollPolicy = useCallback(
    async (partial: Partial<PayrollPolicy>) => {
      const uid = user ? sanitizeId(user.uid) : payrollPolicy.managerId || 'local';
      const policyId =
        user && payrollPolicy.id.startsWith('policy_local')
          ? sanitizeId(`policy_${uid.slice(0, 8)}`)
          : payrollPolicy.id;
      const updated: PayrollPolicy = {
        ...payrollPolicy,
        ...partial,
        id: policyId,
        managerId: uid,
      };
      setPayrollPolicy(updated);

      if (user) {
        try {
          const ref = doc(db, 'payrollSettings', updated.id);
          const snap = await getDoc(ref);
          if (snap.exists()) {
            await updateDoc(ref, {
              monthKey: updated.monthKey,
              overtimeThresholdHours: updated.overtimeThresholdHours,
              overtimeMultiplier: updated.overtimeMultiplier,
              multiSiteAllowancePerSite: updated.multiSiteAllowancePerSite,
              bonusTierHighPct: updated.bonusTierHighPct,
              bonusTierMidPct: updated.bonusTierMidPct,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(ref, {
              ...updated,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.WRITE,
            `payrollSettings/${updated.id}`
          );
        }
      }
    },
    [payrollPolicy, user]
  );

  const markNotificationRead = useCallback(
    async (notificationId: string) => {
      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, isRead: true } : n))
      );
      if (user) {
        try {
          await updateDoc(doc(db, 'notifications', notificationId), {
            isRead: true,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.UPDATE,
            `notifications/${notificationId}`
          );
        }
      }
    },
    [user]
  );

  const markAllNotificationsRead = useCallback(async () => {
    const unreadIds = notifications.filter((n) => !n.isRead).map((n) => n.id);
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    if (user && unreadIds.length > 0) {
      try {
        const batch = writeBatch(db);
        for (const id of unreadIds) {
          batch.update(doc(db, 'notifications', id), {
            isRead: true,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, 'notifications');
      }
    }
  }, [notifications, user]);

  const createInvoice = useCallback(
    async (input: NewInvoiceInput) => {
      const client = clients.find((c) => c.id === input.clientId);
      if (!client) return;

      const totals = calculateInvoiceTotals(
        input.subtotal,
        input.gstRatePct,
        input.tdsRatePct
      );
      const id = sanitizeId(`inv_${Date.now()}`);
      const managerId = user ? sanitizeId(user.uid) : 'mgr_nexta';
      const year = String(new Date().getFullYear());
      const invoiceNumber = clampStr(
        formatInvoiceNumber(invoiceTemplate.invoicePrefix, year, invoices.length + 1),
        40
      );

      const newInvoice: ClientInvoice = {
        id,
        invoiceNumber,
        clientId: client.id,
        clientName: clampStr(client.name, 120),
        billingMonth: clampStr(input.billingMonth, 16),
        workScope: clampStr(input.workScope, 160),
        billableHours: Math.max(0, Math.min(5000, Number(input.billableHours))),
        subtotal: totals.subtotal,
        gstRatePct: Math.max(0, Math.min(28, Number(input.gstRatePct))),
        gstAmount: totals.gstAmount,
        tdsRatePct: Math.max(0, Math.min(30, Number(input.tdsRatePct))),
        tdsAmount: totals.tdsAmount,
        totalAmount: totals.totalAmount,
        netReceivable: totals.netReceivable,
        status: input.status,
        issueDate: clampStr(input.issueDate, 16),
        dueDate: clampStr(input.dueDate, 16),
        paidDate: '',
        managerId,
      };

      setInvoices((prev) => [newInvoice, ...prev]);

      if (user) {
        try {
          await setDoc(doc(db, 'invoices', id), {
            ...newInvoice,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `invoices/${id}`);
        }
      }

      await pushNotification(
        `Invoice ${invoiceNumber} Created`,
        `Raised ${formatCurrencyINR(newInvoice.netReceivable)} net receivable for ${client.name} (${newInvoice.workScope}).`,
        'finance',
        client.name
      );
    },
    [
      clients,
      invoices.length,
      invoiceTemplate.invoicePrefix,
      user,
      pushNotification,
    ]
  );

  const saveInvoiceTemplate = useCallback(
    async (draft: Partial<InvoiceTemplate>) => {
      const uid = user ? sanitizeId(user.uid) : 'local';
      const templateId = user
        ? sanitizeId(invoiceTemplate.id?.startsWith('inv_tpl_') ? invoiceTemplate.id : `inv_tpl_${uid.slice(0, 16)}`)
        : 'inv_tpl_local';
      const sanitized = sanitizeInvoiceTemplate(
        {
          ...invoiceTemplate,
          ...draft,
          id: templateId,
          managerId: uid,
        },
        uid
      );

      setInvoiceTemplate(sanitized);
      persistLocalInvoiceTemplate(sanitized);

      if (user) {
        try {
          const ref = doc(db, 'invoiceTemplates', templateId);
          const existingSnap = await getDoc(ref);
          if (existingSnap.exists()) {
            const { id: _id, managerId: _mgr, ...updatableFields } = sanitized;
            await updateDoc(ref, {
              ...updatableFields,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(ref, {
              ...sanitized,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.WRITE,
            `invoiceTemplates/${templateId}`
          );
        }
      }

      await pushNotification(
        'Invoice Template Saved',
        `Updated invoice branding & layout for ${sanitized.companyName} (${sanitized.layout} theme).`,
        'finance',
        sanitized.companyName
      );
    },
    [invoiceTemplate, user, pushNotification]
  );

  const resetInvoiceTemplate = useCallback(async () => {
    const uid = user ? sanitizeId(user.uid) : 'local';
    const fresh = createDefaultInvoiceTemplate(uid);
    await saveInvoiceTemplate(fresh);
  }, [user, saveInvoiceTemplate]);

  const saveComplianceConfig = useCallback(
    async (draft: Partial<ComplianceConfig>) => {
      const uid = user ? sanitizeId(user.uid) : 'local';
      const configId = user
        ? sanitizeId(
            complianceConfig.id?.startsWith('cmp_cfg_') && !complianceConfig.id.includes('local')
              ? complianceConfig.id
              : `cmp_cfg_${uid.slice(0, 16)}`
          )
        : 'cmp_cfg_local';
      const sanitized = sanitizeComplianceConfig(
        {
          ...complianceConfig,
          ...draft,
          id: configId,
          managerId: uid,
        },
        uid
      );

      setComplianceConfig(sanitized);
      persistLocalComplianceConfig(sanitized);

      if (user) {
        try {
          const ref = doc(db, 'complianceConfigs', configId);
          const existingSnap = await getDoc(ref);
          if (existingSnap.exists()) {
            const { id: _id, managerId: _mgr, ...updatableFields } = sanitized;
            await updateDoc(ref, {
              ...updatableFields,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(ref, {
              ...sanitized,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.WRITE,
            `complianceConfigs/${configId}`
          );
        }
      }

      await pushNotification(
        'Tax & Compliance Settings Saved',
        `Updated GST (${sanitized.gstEnabled ? `${sanitized.gstRatePct}% ${sanitized.gstMode.toUpperCase()}` : 'Off'}) and TDS configuration.`,
        'finance',
        'Tax & Compliance'
      );
    },
    [complianceConfig, user, pushNotification]
  );

  const resetComplianceConfig = useCallback(async () => {
    const uid = user ? sanitizeId(user.uid) : 'local';
    const fresh = createDefaultComplianceConfig(uid);
    await saveComplianceConfig(fresh);
  }, [user, saveComplianceConfig]);

  const updateInvoiceStatus = useCallback(
    async (invoiceId: string, status: InvoiceStatus) => {
      const existing = invoices.find((inv) => inv.id === invoiceId);
      if (!existing || existing.status === 'paid') return;

      const paidDate =
        status === 'paid' ? todayIsoDate() : existing.paidDate;

      setInvoices((prev) =>
        prev.map((inv) =>
          inv.id === invoiceId ? { ...inv, status, paidDate } : inv
        )
      );

      if (user) {
        try {
          await updateDoc(doc(db, 'invoices', invoiceId), {
            status,
            paidDate,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `invoices/${invoiceId}`);
        }
      }

      if (status === 'paid') {
        const txId = sanitizeId(`btx_inv_${Date.now()}`);
        const managerId = user ? sanitizeId(user.uid) : 'mgr_nexta';
        const autoTx: BankTransaction = {
          id: txId,
          accountId: 'bank_hdfc',
          accountName: BANK_ACCOUNT_META.bank_hdfc.name,
          txDate: paidDate,
          txType: 'credit',
          amount: existing.netReceivable,
          counterparty: clampStr(existing.clientName, 120),
          category: 'Client Invoice Settlement',
          paymentMode: 'NEFT',
          referenceNumber: clampStr(`UTR-${existing.invoiceNumber}`, 60),
          reconciled: false,
          notes: clampStr(
            `Auto-recorded net receipt (after TDS) for ${existing.invoiceNumber}`,
            260
          ),
          managerId,
        };
        setBankTransactions((prev) => [autoTx, ...prev]);

        if (user) {
          try {
            await setDoc(doc(db, 'bankTransactions', txId), {
              ...autoTx,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            handleFirestoreError(
              err,
              OperationType.CREATE,
              `bankTransactions/${txId}`
            );
          }
        }
      }

      const label =
        status === 'paid'
          ? 'Payment Recorded'
          : status === 'sent'
            ? 'Invoice Dispatched'
            : status === 'overdue'
              ? 'Invoice Flagged Overdue'
              : 'Invoice Updated';

      await pushNotification(
        `${label} — ${existing.invoiceNumber}`,
        `${existing.clientName} (${formatCurrencyINR(existing.netReceivable)} net receivable) marked as ${status}.`,
        'finance',
        existing.clientName
      );
    },
    [invoices, user, pushNotification]
  );

  const addExpense = useCallback(
    async (input: NewExpenseInput) => {
      const member = staff.find((s) => s.id === input.staffId);
      const client = clients.find((c) => c.id === input.clientId);
      if (!member || !client) return;

      const cleanAmount = Math.max(1, Math.min(50000000, Math.round(input.amount)));
      const cleanItc = Math.max(
        0,
        Math.min(15000000, Math.round(input.gstItcAmount))
      );
      const id = sanitizeId(`exp_${Date.now()}`);
      const managerId = user ? sanitizeId(user.uid) : 'mgr_nexta';

      const newExpense: FinanceExpense = {
        id,
        title: clampStr(input.title, 140),
        category: input.category,
        staffId: member.id,
        staffName: clampStr(member.name, 100),
        clientId: client.id,
        clientName: clampStr(client.name, 120),
        expenseDate: clampStr(input.expenseDate, 16),
        amount: cleanAmount,
        gstItcAmount: cleanItc,
        reimbursable: Boolean(input.reimbursable),
        status: 'pending',
        notes: clampStr(input.notes, 300),
        managerId,
      };

      setExpenses((prev) => [newExpense, ...prev]);

      if (user) {
        try {
          await setDoc(doc(db, 'expenses', id), {
            ...newExpense,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `expenses/${id}`);
        }
      }

      await pushNotification(
        'Expense Claim Submitted',
        `${member.name} logged ${formatCurrencyINR(cleanAmount)} (${input.category}) for ${client.name}.`,
        'finance',
        client.name
      );
    },
    [staff, clients, user, pushNotification]
  );

  const updateExpenseStatus = useCallback(
    async (expenseId: string, status: ExpenseStatus) => {
      const existing = expenses.find((e) => e.id === expenseId);
      if (
        !existing ||
        existing.status === 'reimbursed' ||
        existing.status === 'rejected'
      ) {
        return;
      }

      setExpenses((prev) =>
        prev.map((e) => (e.id === expenseId ? { ...e, status } : e))
      );

      if (user) {
        try {
          await updateDoc(doc(db, 'expenses', expenseId), {
            status,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `expenses/${expenseId}`);
        }
      }

      await pushNotification(
        `Expense ${status.charAt(0).toUpperCase() + status.slice(1)}`,
        `"${existing.title}" (${formatCurrencyINR(existing.amount)}) for ${existing.clientName} marked ${status}.`,
        'finance',
        existing.clientName
      );
    },
    [expenses, user, pushNotification]
  );

  const postJournalEntry = useCallback(
    async (input: NewJournalEntryInput) => {
      const client = clients.find((c) => c.id === input.clientId);
      const cleanAmt = Math.round(Number(input.amount));
      if (
        !client ||
        !input.debitAccountCode ||
        !input.creditAccountCode ||
        input.debitAccountCode === input.creditAccountCode ||
        Number.isNaN(cleanAmt) ||
        cleanAmt <= 0
      ) {
        return;
      }

      const id = sanitizeId(`jv_${Date.now()}`);
      const managerId = user ? sanitizeId(user.uid) : 'mgr_nexta';
      const seqNum = String(journalEntries.length + 1).padStart(3, '0');
      const year = new Date().getFullYear();
      const voucherNumber = clampStr(`JV-${year}-${seqNum}`, 40);
      const debitAccountName = clampStr(
        getAccountNameByCode(input.debitAccountCode),
        100
      );
      const creditAccountName = clampStr(
        getAccountNameByCode(input.creditAccountCode),
        100
      );

      const newEntry: JournalEntry = {
        id,
        voucherNumber,
        entryDate: clampStr(input.entryDate, 16),
        narration: clampStr(input.narration, 240),
        debitAccountCode: clampStr(input.debitAccountCode, 16),
        debitAccountName,
        creditAccountCode: clampStr(input.creditAccountCode, 16),
        creditAccountName,
        amount: Math.min(50000000, cleanAmt),
        referenceType: 'manual',
        clientId: client.id,
        clientName: clampStr(client.name, 120),
        status: 'posted',
        isSystemGenerated: false,
        managerId,
      };

      setJournalEntries((prev) => [newEntry, ...prev]);

      if (user) {
        try {
          await setDoc(doc(db, 'journalEntries', id), {
            id: newEntry.id,
            voucherNumber: newEntry.voucherNumber,
            entryDate: newEntry.entryDate,
            narration: newEntry.narration,
            debitAccountCode: newEntry.debitAccountCode,
            debitAccountName: newEntry.debitAccountName,
            creditAccountCode: newEntry.creditAccountCode,
            creditAccountName: newEntry.creditAccountName,
            amount: newEntry.amount,
            referenceType: newEntry.referenceType,
            clientId: newEntry.clientId,
            clientName: newEntry.clientName,
            status: newEntry.status,
            managerId: newEntry.managerId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.CREATE,
            `journalEntries/${id}`
          );
        }
      }

      await pushNotification(
        `Journal Voucher ${voucherNumber} Posted`,
        `Dr ${newEntry.debitAccountCode} / Cr ${newEntry.creditAccountCode} for ${formatCurrencyINR(newEntry.amount)} (${client.name}).`,
        'finance',
        client.name
      );
    },
    [clients, journalEntries.length, user, pushNotification]
  );

  const reverseJournalEntry = useCallback(
    async (entryId: string) => {
      const existing = journalEntries.find((j) => j.id === entryId);
      if (
        !existing ||
        existing.isSystemGenerated ||
        existing.status === 'reversed'
      ) {
        return;
      }

      setJournalEntries((prev) =>
        prev.map((j) =>
          j.id === entryId ? { ...j, status: 'reversed' } : j
        )
      );

      if (user) {
        try {
          await updateDoc(doc(db, 'journalEntries', entryId), {
            status: 'reversed',
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.UPDATE,
            `journalEntries/${entryId}`
          );
        }
      }

      await pushNotification(
        `Journal Voucher ${existing.voucherNumber} Reversed`,
        `Reversed ${formatCurrencyINR(existing.amount)} (${existing.debitAccountCode} / ${existing.creditAccountCode}).`,
        'finance',
        existing.clientName
      );
    },
    [journalEntries, user, pushNotification]
  );

  const recordBankTransaction = useCallback(
    async (input: NewBankTxInput) => {
      const meta = BANK_ACCOUNT_META[input.accountId];
      const cleanAmt = Math.round(Number(input.amount));
      if (!meta || Number.isNaN(cleanAmt) || cleanAmt <= 0) return;

      const id = sanitizeId(`btx_${Date.now()}`);
      const managerId = user ? sanitizeId(user.uid) : 'mgr_nexta';
      const newTx: BankTransaction = {
        id,
        accountId: input.accountId,
        accountName: clampStr(meta.name, 100),
        txDate: clampStr(input.txDate, 16),
        txType: input.txType,
        amount: Math.min(50000000, cleanAmt),
        counterparty: clampStr(input.counterparty, 120),
        category: clampStr(input.category, 80),
        paymentMode: input.paymentMode,
        referenceNumber: clampStr(input.referenceNumber || `REF-${Date.now().toString().slice(-6)}`, 60),
        reconciled: false,
        notes: clampStr(input.notes, 260),
        managerId,
      };

      setBankTransactions((prev) => [newTx, ...prev]);

      if (user) {
        try {
          await setDoc(doc(db, 'bankTransactions', id), {
            ...newTx,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.CREATE,
            `bankTransactions/${id}`
          );
        }
      }

      await pushNotification(
        `Bank ${input.txType === 'credit' ? 'Receipt' : 'Payment'} Recorded`,
        `${formatCurrencyINR(newTx.amount)} (${newTx.paymentMode}) — ${newTx.counterparty} in ${meta.name}.`,
        'finance',
        meta.name
      );
    },
    [user, pushNotification]
  );

  const reconcileBankTransaction = useCallback(
    async (txId: string) => {
      const existing = bankTransactions.find((t) => t.id === txId);
      if (!existing || existing.reconciled) return;

      setBankTransactions((prev) =>
        prev.map((t) => (t.id === txId ? { ...t, reconciled: true } : t))
      );

      if (user) {
        try {
          await updateDoc(doc(db, 'bankTransactions', txId), {
            reconciled: true,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.UPDATE,
            `bankTransactions/${txId}`
          );
        }
      }

      await pushNotification(
        'Bank Entry Reconciled',
        `Matched ${existing.referenceNumber} (${formatCurrencyINR(existing.amount)}) in ${existing.accountName}.`,
        'finance',
        existing.accountName
      );
    },
    [bankTransactions, user, pushNotification]
  );

  const updateClientBudget = useCallback(
    async (clientId: string, monthlyFeeTarget: number, budgetedHours: number) => {
      const cleanFee = Math.max(0, Math.min(100000000, Math.round(monthlyFeeTarget)));
      const cleanHrs = Math.max(0, Math.min(5000, Number(budgetedHours.toFixed(1))));
      const budgetId = sanitizeId(`budget_${clientId}`);
      const managerId = user ? sanitizeId(user.uid) : 'mgr_nexta';

      setClientBudgets((prev) => {
        const exists = prev.some((b) => b.clientId === clientId);
        if (exists) {
          return prev.map((b) =>
            b.clientId === clientId
              ? { ...b, id: b.id || budgetId, monthlyFeeTarget: cleanFee, budgetedHours: cleanHrs }
              : b
          );
        }
        return [
          ...prev,
          {
            id: budgetId,
            clientId,
            monthlyFeeTarget: cleanFee,
            budgetedHours: cleanHrs,
            managerId,
          },
        ];
      });

      if (user) {
        try {
          const ref = doc(db, 'clientBudgets', budgetId);
          const snap = await getDoc(ref);
          if (snap.exists()) {
            await updateDoc(ref, {
              monthlyFeeTarget: cleanFee,
              budgetedHours: cleanHrs,
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(ref, {
              id: budgetId,
              clientId,
              monthlyFeeTarget: cleanFee,
              budgetedHours: cleanHrs,
              managerId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `clientBudgets/${budgetId}`);
        }
      }
    },
    [user]
  );

  const editTask = useCallback(
    async (taskId: string, input: EditTaskInput) => {
      const existing = tasks.find((t) => t.id === taskId);
      const client = clients.find((c) => c.id === input.clientId);
      const assignee = staff.find((s) => s.id === input.assigneeId);
      if (!existing || !client || !assignee) return;

      const cleanProgress = Math.max(0, Math.min(100, Math.round(input.progress)));
      const cleanEst = Math.max(0.5, Math.min(500, Number(input.estimatedHours)));
      const cleanLogged = Math.max(0, Math.min(500, Number(input.loggedHours)));
      const cleanQuality = Math.max(1, Math.min(100, Math.round(input.qualityScore)));

      const patch = {
        title: clampStr(input.title, 160),
        clientId: client.id,
        clientName: client.name,
        workType: input.workType,
        assigneeId: assignee.id,
        assigneeUid: assignee.ownerId,
        assigneeName: assignee.name,
        priority: input.priority,
        status: input.status,
        progress: input.status === 'completed' ? 100 : cleanProgress,
        estimatedHours: cleanEst,
        loggedHours: cleanLogged,
        qualityScore: cleanQuality,
        dueDate: input.dueDate,
      };

      setTasks((prev) =>
        prev.map((t) => (t.id === taskId ? { ...t, ...patch } : t))
      );

      if (user) {
        try {
          await updateDoc(doc(db, 'tasks', taskId), {
            ...patch,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `tasks/${taskId}`);
        }
      }

      await pushNotification(
        'Accounting Task Updated',
        `Updated "${patch.title}" (${patch.clientName} · ${patch.assigneeName}).`,
        'task_update',
        patch.clientName
      );
    },
    [tasks, clients, staff, user, pushNotification]
  );

  const deleteTask = useCallback(
    async (taskId: string) => {
      const existing = tasks.find((t) => t.id === taskId);
      if (!existing) return;

      setTasks((prev) => prev.filter((t) => t.id !== taskId));

      if (user) {
        try {
          await deleteDoc(doc(db, 'tasks', taskId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `tasks/${taskId}`);
        }
      }

      await pushNotification(
        'Accounting Task Deleted',
        `Removed "${existing.title}" from ${existing.clientName}.`,
        'task_update',
        existing.clientName
      );
    },
    [tasks, user, pushNotification]
  );

  const editDutyLog = useCallback(
    async (logId: string, input: EditDutyLogInput) => {
      const existing = dutyLogs.find((l) => l.id === logId);
      const client = clients.find((c) => c.id === input.clientId);
      if (!existing || !client) return;

      const geo = verifyGeofence(existing.lat, existing.lng, client);
      const cleanHours = Math.max(0.25, Math.min(24, Number(input.hoursWorked)));

      const patch = {
        clientId: client.id,
        clientName: client.name,
        workDate: input.workDate,
        checkInTime: clampStr(input.checkInTime, 12),
        checkOutTime: clampStr(input.checkOutTime, 12),
        hoursWorked: cleanHours,
        distanceMeters: geo.distanceMeters,
        geofenceVerified: geo.verified,
        notes: clampStr(input.notes, 300),
      };

      setDutyLogs((prev) =>
        prev.map((l) => (l.id === logId ? { ...l, ...patch } : l))
      );

      if (user) {
        try {
          await updateDoc(doc(db, 'dutyLogs', logId), {
            ...patch,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `dutyLogs/${logId}`);
        }
      }

      await pushNotification(
        'GPS Duty Shift Corrected',
        `Updated ${existing.staffName}'s shift at ${client.name} (${cleanHours}h on ${patch.workDate}).`,
        'gps_checkin',
        client.name
      );
    },
    [dutyLogs, clients, user, pushNotification]
  );

  const deleteDutyLog = useCallback(
    async (logId: string) => {
      const existing = dutyLogs.find((l) => l.id === logId);
      if (!existing) return;

      setDutyLogs((prev) => prev.filter((l) => l.id !== logId));

      if (user) {
        try {
          await deleteDoc(doc(db, 'dutyLogs', logId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `dutyLogs/${logId}`);
        }
      }

      await pushNotification(
        'GPS Duty Shift Deleted',
        `Removed ${existing.hoursWorked}h shift for ${existing.staffName} at ${existing.clientName} (${existing.workDate}). Payroll recalculated.`,
        'gps_checkin',
        existing.clientName
      );
    },
    [dutyLogs, user, pushNotification]
  );

  const editInvoice = useCallback(
    async (invoiceId: string, input: EditInvoiceInput) => {
      const existing = invoices.find((i) => i.id === invoiceId);
      const client = clients.find((c) => c.id === input.clientId);
      if (!existing || !client) return;

      const cleanSubtotal = Math.max(0, Math.round(input.subtotal));
      const cleanHours = Math.max(0, Math.min(5000, Number(input.billableHours) || 0));
      const totals = calculateInvoiceTotals(
        cleanSubtotal,
        input.gstRatePct,
        input.tdsRatePct
      );
      const paidDate =
        input.status === 'paid'
          ? existing.paidDate || todayIsoDate()
          : '';

      const patch = {
        clientId: client.id,
        clientName: client.name,
        billingMonth: clampStr(input.billingMonth, 20),
        workScope: clampStr(input.workScope, 180),
        billableHours: cleanHours,
        subtotal: cleanSubtotal,
        gstRatePct: input.gstRatePct,
        gstAmount: totals.gstAmount,
        tdsRatePct: input.tdsRatePct,
        tdsAmount: totals.tdsAmount,
        totalAmount: totals.totalAmount,
        netReceivable: totals.netReceivable,
        issueDate: input.issueDate,
        dueDate: input.dueDate,
        status: input.status,
        paidDate,
      };

      setInvoices((prev) =>
        prev.map((inv) => (inv.id === invoiceId ? { ...inv, ...patch } : inv))
      );

      if (user) {
        try {
          await updateDoc(doc(db, 'invoices', invoiceId), {
            ...patch,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.UPDATE,
            `invoices/${invoiceId}`
          );
        }
      }

      await pushNotification(
        'Invoice Revised',
        `Updated ${existing.invoiceNumber} (${client.name}) — Gross ${formatCurrencyINR(patch.totalAmount)}, Net ${formatCurrencyINR(patch.netReceivable)}.`,
        'finance',
        client.name
      );
    },
    [invoices, clients, user, pushNotification]
  );

  const deleteInvoice = useCallback(
    async (invoiceId: string) => {
      const existing = invoices.find((i) => i.id === invoiceId);
      if (!existing) return;

      setInvoices((prev) => prev.filter((i) => i.id !== invoiceId));

      if (user) {
        try {
          await deleteDoc(doc(db, 'invoices', invoiceId));
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.DELETE,
            `invoices/${invoiceId}`
          );
        }
      }

      await pushNotification(
        'Invoice Deleted',
        `Removed ${existing.invoiceNumber} (${existing.clientName} · ${formatCurrencyINR(existing.totalAmount)}) from AR & Revenue books.`,
        'finance',
        existing.clientName
      );
    },
    [invoices, user, pushNotification]
  );

  const editExpense = useCallback(
    async (expenseId: string, input: EditExpenseInput) => {
      const existing = expenses.find((e) => e.id === expenseId);
      const member = staff.find((s) => s.id === input.staffId);
      const client = clients.find((c) => c.id === input.clientId);
      if (!existing || !member || !client) return;

      const cleanAmount = Math.max(1, Math.round(input.amount));
      const cleanItc = Math.max(
        0,
        Math.min(cleanAmount, Math.round(input.gstItcAmount))
      );

      const patch = {
        title: clampStr(input.title, 150),
        category: input.category,
        staffId: member.id,
        staffName: member.name,
        clientId: client.id,
        clientName: client.name,
        expenseDate: input.expenseDate,
        amount: cleanAmount,
        gstItcAmount: cleanItc,
        reimbursable: Boolean(input.reimbursable),
        status: input.status,
        notes: clampStr(input.notes, 280),
      };

      setExpenses((prev) =>
        prev.map((exp) => (exp.id === expenseId ? { ...exp, ...patch } : exp))
      );

      if (user) {
        try {
          await updateDoc(doc(db, 'expenses', expenseId), {
            ...patch,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.UPDATE,
            `expenses/${expenseId}`
          );
        }
      }

      await pushNotification(
        'Expense Entry Updated',
        `Revised "${patch.title}" (${formatCurrencyINR(patch.amount)}) for ${patch.clientName}.`,
        'finance',
        patch.clientName
      );
    },
    [expenses, staff, clients, user, pushNotification]
  );

  const deleteExpense = useCallback(
    async (expenseId: string) => {
      const existing = expenses.find((e) => e.id === expenseId);
      if (!existing) return;

      setExpenses((prev) => prev.filter((e) => e.id !== expenseId));

      if (user) {
        try {
          await deleteDoc(doc(db, 'expenses', expenseId));
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.DELETE,
            `expenses/${expenseId}`
          );
        }
      }

      await pushNotification(
        'Expense Entry Deleted',
        `Removed "${existing.title}" (${formatCurrencyINR(existing.amount)}) from operating expenses.`,
        'finance',
        existing.clientName
      );
    },
    [expenses, user, pushNotification]
  );

  const editJournalEntry = useCallback(
    async (entryId: string, input: EditJournalEntryInput) => {
      const existing = journalEntries.find((j) => j.id === entryId);
      const client = clients.find((c) => c.id === input.clientId);
      if (
        !existing ||
        !client ||
        input.debitAccountCode === input.creditAccountCode
      ) {
        return;
      }

      const cleanAmount = Math.max(1, Math.round(input.amount));
      const patch = {
        entryDate: input.entryDate,
        narration: clampStr(input.narration, 220),
        debitAccountCode: input.debitAccountCode,
        debitAccountName: getAccountNameByCode(input.debitAccountCode),
        creditAccountCode: input.creditAccountCode,
        creditAccountName: getAccountNameByCode(input.creditAccountCode),
        amount: cleanAmount,
        clientId: client.id,
        clientName: client.name,
      };

      setJournalEntries((prev) =>
        prev.map((j) => (j.id === entryId ? { ...j, ...patch } : j))
      );

      if (user) {
        try {
          await updateDoc(doc(db, 'journalEntries', entryId), {
            ...patch,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.UPDATE,
            `journalEntries/${entryId}`
          );
        }
      }

      await pushNotification(
        'Journal Voucher Revised',
        `Updated ${existing.voucherNumber}: Dr ${patch.debitAccountName} / Cr ${patch.creditAccountName} for ${formatCurrencyINR(patch.amount)}.`,
        'finance',
        client.name
      );
    },
    [journalEntries, clients, user, pushNotification]
  );

  const deleteJournalEntry = useCallback(
    async (entryId: string) => {
      const existing = journalEntries.find((j) => j.id === entryId);
      if (!existing) return;

      setJournalEntries((prev) => prev.filter((j) => j.id !== entryId));

      if (user) {
        try {
          await deleteDoc(doc(db, 'journalEntries', entryId));
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.DELETE,
            `journalEntries/${entryId}`
          );
        }
      }

      await pushNotification(
        'Journal Voucher Deleted',
        `Removed manual voucher ${existing.voucherNumber} (${formatCurrencyINR(existing.amount)}) from general ledger.`,
        'finance',
        existing.clientName
      );
    },
    [journalEntries, user, pushNotification]
  );

  const editBankTransaction = useCallback(
    async (txId: string, input: EditBankTxInput) => {
      const existing = bankTransactions.find((t) => t.id === txId);
      if (!existing) return;
      const meta = BANK_ACCOUNT_META[input.accountId];

      const cleanAmount = Math.max(1, Math.round(input.amount));
      const patch = {
        accountId: input.accountId,
        accountName: meta.name,
        txDate: input.txDate,
        txType: input.txType,
        amount: cleanAmount,
        counterparty: clampStr(input.counterparty, 120),
        category: clampStr(input.category, 80),
        paymentMode: input.paymentMode,
        referenceNumber: clampStr(input.referenceNumber, 60),
        reconciled: Boolean(input.reconciled),
        notes: clampStr(input.notes, 260),
      };

      setBankTransactions((prev) =>
        prev.map((t) => (t.id === txId ? { ...t, ...patch } : t))
      );

      if (user) {
        try {
          await updateDoc(doc(db, 'bankTransactions', txId), {
            ...patch,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.UPDATE,
            `bankTransactions/${txId}`
          );
        }
      }

      await pushNotification(
        'Bank Entry Updated',
        `Revised ${patch.referenceNumber} (${formatCurrencyINR(patch.amount)}) in ${meta.name}.`,
        'finance',
        meta.name
      );
    },
    [bankTransactions, user, pushNotification]
  );

  const deleteBankTransaction = useCallback(
    async (txId: string) => {
      const existing = bankTransactions.find((t) => t.id === txId);
      if (!existing) return;

      setBankTransactions((prev) => prev.filter((t) => t.id !== txId));

      if (user) {
        try {
          await deleteDoc(doc(db, 'bankTransactions', txId));
        } catch (err) {
          handleFirestoreError(
            err,
            OperationType.DELETE,
            `bankTransactions/${txId}`
          );
        }
      }

      await pushNotification(
        'Bank Entry Deleted',
        `Removed ${existing.referenceNumber} (${formatCurrencyINR(existing.amount)}) from ${existing.accountName}.`,
        'finance',
        existing.accountName
      );
    },
    [bankTransactions, user, pushNotification]
  );

  // --- Practice Master Data CRUD (Staff & Client Sites) ---

  const addStaff = useCallback(
    async (input: StaffInput) => {
      const id = sanitizeId(`staff_${Date.now()}`);
      const ownerId = user ? sanitizeId(user.uid) : 'mgr_nexta';
      const selectedSite = clients.find((c) => c.id === input.currentSiteId);
      const newMember: StaffMember = {
        id,
        ownerId,
        name: clampStr(input.name, 100),
        designation: clampStr(input.designation, 100),
        department: clampStr(input.department, 80),
        avatarUrl: '',
        baseSalary: Math.max(0, Math.min(10000000, Math.round(Number(input.baseSalary) || 0))),
        hourlyRate: Math.max(0, Math.min(100000, Math.round(Number(input.hourlyRate) || 0))),
        status: input.status,
        currentSiteId: selectedSite ? selectedSite.id : '',
        currentLat: selectedSite ? selectedSite.lat : 19.076,
        currentLng: selectedSite ? selectedSite.lng : 72.8777,
        lastCheckInAt: 'Not checked in',
      };

      setStaff((prev) => [newMember, ...prev]);

      if (user) {
        try {
          await setDoc(doc(db, 'staff', id), {
            ...newMember,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `staff/${id}`);
        }
      }

      await pushNotification(
        'Staff Member Added',
        `${newMember.name} (${newMember.designation}) added to Nexta Professional roster.`,
        'payroll',
        selectedSite?.name || 'HQ Roster'
      );
    },
    [clients, user, pushNotification]
  );

  const editStaff = useCallback(
    async (staffId: string, input: StaffInput) => {
      const existing = staff.find((s) => s.id === staffId);
      if (!existing) return;
      const selectedSite = clients.find((c) => c.id === input.currentSiteId);
      const patch = {
        name: clampStr(input.name, 100),
        designation: clampStr(input.designation, 100),
        department: clampStr(input.department, 80),
        baseSalary: Math.max(0, Math.min(10000000, Math.round(Number(input.baseSalary) || 0))),
        hourlyRate: Math.max(0, Math.min(100000, Math.round(Number(input.hourlyRate) || 0))),
        status: input.status,
        currentSiteId: selectedSite ? selectedSite.id : '',
        currentLat: selectedSite ? selectedSite.lat : existing.currentLat,
        currentLng: selectedSite ? selectedSite.lng : existing.currentLng,
      };

      setStaff((prev) =>
        prev.map((s) => (s.id === staffId ? { ...s, ...patch } : s))
      );

      if (user) {
        try {
          await updateDoc(doc(db, 'staff', staffId), {
            ...patch,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `staff/${staffId}`);
        }
      }

      await pushNotification(
        'Staff Profile Updated',
        `Updated compensation & role for ${patch.name} (${patch.designation}).`,
        'payroll',
        selectedSite?.name || 'HQ Roster'
      );
    },
    [staff, clients, user, pushNotification]
  );

  const deleteStaff = useCallback(
    async (staffId: string) => {
      const existing = staff.find((s) => s.id === staffId);
      if (!existing) return;

      setStaff((prev) => prev.filter((s) => s.id !== staffId));

      if (user) {
        try {
          await deleteDoc(doc(db, 'staff', staffId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `staff/${staffId}`);
        }
      }

      await pushNotification(
        'Staff Member Removed',
        `Removed ${existing.name} from the active staff roster.`,
        'payroll',
        'HQ Roster'
      );
    },
    [staff, user, pushNotification]
  );

  const addClient = useCallback(
    async (input: ClientSiteInput) => {
      const id = sanitizeId(`client_${Date.now()}`);
      const managerId = user ? sanitizeId(user.uid) : 'mgr_nexta';
      const cleanLat = Math.max(-90, Math.min(90, Number(input.lat) || 19.076));
      const cleanLng = Math.max(-180, Math.min(180, Number(input.lng) || 72.8777));
      const cleanRadius = Math.max(
        25,
        Math.min(10000, Math.round(Number(input.geofenceRadiusMeters) || 300))
      );

      const cleanCategories: WorkType[] =
        Array.isArray(input.workCategories) && input.workCategories.length > 0
          ? Array.from(new Set(input.workCategories)).slice(0, 10)
          : [input.workCategory];
      const cleanAgreedAmount = Math.max(
        0,
        Math.min(100000000, Math.round(Number(input.agreedAmount) || 0))
      );

      const newClient: ClientSite = {
        id,
        name: clampStr(input.name, 120),
        siteCode: clampStr(input.siteCode.toUpperCase(), 32),
        workCategory: cleanCategories[0],
        workCategories: cleanCategories,
        agreedAmount: cleanAgreedAmount,
        city: clampStr(input.city, 80),
        address: clampStr(input.address, 240),
        lat: Number(cleanLat.toFixed(6)),
        lng: Number(cleanLng.toFixed(6)),
        geofenceRadiusMeters: cleanRadius,
        managerId,
      };

      setClients((prev) => [newClient, ...prev]);

      if (user) {
        try {
          await setDoc(doc(db, 'clients', id), {
            ...newClient,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `clients/${id}`);
        }
      }

      await pushNotification(
        'Client Site Added',
        `${newClient.name} (${newClient.siteCode} · ${newClient.city}) registered with ${newClient.geofenceRadiusMeters}m GPS geofence.`,
        'reallocation',
        newClient.name
      );
    },
    [user, pushNotification]
  );

  const editClient = useCallback(
    async (clientId: string, input: ClientSiteInput) => {
      const existing = clients.find((c) => c.id === clientId);
      if (!existing) return;

      const cleanLat = Math.max(-90, Math.min(90, Number(input.lat) || existing.lat));
      const cleanLng = Math.max(-180, Math.min(180, Number(input.lng) || existing.lng));
      const cleanRadius = Math.max(
        25,
        Math.min(10000, Math.round(Number(input.geofenceRadiusMeters) || 300))
      );

      const cleanCategories: WorkType[] =
        Array.isArray(input.workCategories) && input.workCategories.length > 0
          ? Array.from(new Set(input.workCategories)).slice(0, 10)
          : [input.workCategory];
      const cleanAgreedAmount = Math.max(
        0,
        Math.min(100000000, Math.round(Number(input.agreedAmount) || 0))
      );

      const patch = {
        name: clampStr(input.name, 120),
        siteCode: clampStr(input.siteCode.toUpperCase(), 32),
        workCategory: cleanCategories[0],
        workCategories: cleanCategories,
        agreedAmount: cleanAgreedAmount,
        city: clampStr(input.city, 80),
        address: clampStr(input.address, 240),
        lat: Number(cleanLat.toFixed(6)),
        lng: Number(cleanLng.toFixed(6)),
        geofenceRadiusMeters: cleanRadius,
      };

      setClients((prev) =>
        prev.map((c) => (c.id === clientId ? { ...c, ...patch } : c))
      );

      if (user) {
        try {
          await updateDoc(doc(db, 'clients', clientId), {
            ...patch,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `clients/${clientId}`);
        }
      }

      await pushNotification(
        'Client Site Updated',
        `Updated site details & geofence for ${patch.name} (${patch.siteCode}).`,
        'reallocation',
        patch.name
      );
    },
    [clients, user, pushNotification]
  );

  const deleteClient = useCallback(
    async (clientId: string) => {
      const existing = clients.find((c) => c.id === clientId);
      if (!existing) return;

      const linkedBudget = clientBudgets.find((b) => b.clientId === clientId);
      setClients((prev) => prev.filter((c) => c.id !== clientId));
      setClientBudgets((prev) => prev.filter((b) => b.clientId !== clientId));

      if (user) {
        try {
          if (linkedBudget?.id) {
            await deleteDoc(doc(db, 'clientBudgets', linkedBudget.id));
          }
          await deleteDoc(doc(db, 'clients', clientId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `clients/${clientId}`);
        }
      }

      await pushNotification(
        'Client Site Removed',
        `Removed ${existing.name} (${existing.siteCode}) from active client sites.`,
        'reallocation',
        existing.name
      );
    },
    [clients, clientBudgets, user, pushNotification]
  );

  // --- Safe Legacy Test Data Detection & Surgical Cleanup ---
  const legacySeedScan = useMemo(
    () =>
      findLegacySeedRecords({
        clients,
        staff,
        tasks,
        dutyLogs,
        invoices,
        expenses,
        journalEntries,
        bankTransactions,
        notifications,
        clientBudgets,
      }),
    [
      clients,
      staff,
      tasks,
      dutyLogs,
      invoices,
      expenses,
      journalEntries,
      bankTransactions,
      notifications,
      clientBudgets,
    ]
  );

  const purgeLegacyTestData = useCallback(async (): Promise<{ removedCount: number }> => {
    const scan = findLegacySeedRecords({
      clients,
      staff,
      tasks,
      dutyLogs,
      invoices,
      expenses,
      journalEntries,
      bankTransactions,
      notifications,
      clientBudgets,
    });
    if (scan.totalCount === 0) return { removedCount: 0 };

    // Delete child collections first, then parent collections (staff & clients)
    const deletionOrder: SeedCollectionKey[] = [
      'tasks',
      'dutyLogs',
      'invoices',
      'expenses',
      'journalEntries',
      'bankTransactions',
      'notifications',
      'clientBudgets',
      'staff',
      'clients',
    ];

    const idSets: Record<SeedCollectionKey, Set<string>> = {
      clients: new Set(scan.idsByCollection.clients),
      staff: new Set(scan.idsByCollection.staff),
      tasks: new Set(scan.idsByCollection.tasks),
      dutyLogs: new Set(scan.idsByCollection.dutyLogs),
      invoices: new Set(scan.idsByCollection.invoices),
      expenses: new Set(scan.idsByCollection.expenses),
      journalEntries: new Set(scan.idsByCollection.journalEntries),
      bankTransactions: new Set(scan.idsByCollection.bankTransactions),
      notifications: new Set(scan.idsByCollection.notifications),
      clientBudgets: new Set(scan.idsByCollection.clientBudgets),
    };

    if (user) {
      setSyncingCloud(true);
      try {
        // Delete in batches (<= 400 writes per batch) preserving child-before-parent order
        const ops: Array<{ col: SeedCollectionKey; id: string }> = [];
        for (const col of deletionOrder) {
          for (const id of scan.idsByCollection[col]) {
            ops.push({ col, id });
          }
        }
        for (let i = 0; i < ops.length; i += 400) {
          const batch = writeBatch(db);
          for (const op of ops.slice(i, i + 400)) {
            batch.delete(doc(db, op.col, op.id));
          }
          await batch.commit();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, 'legacy_seed_cleanup');
      } finally {
        setSyncingCloud(false);
      }
    }

    setTasks((prev) => prev.filter((r) => !idSets.tasks.has(r.id)));
    setDutyLogs((prev) => prev.filter((r) => !idSets.dutyLogs.has(r.id)));
    setInvoices((prev) => prev.filter((r) => !idSets.invoices.has(r.id)));
    setExpenses((prev) => prev.filter((r) => !idSets.expenses.has(r.id)));
    setJournalEntries((prev) => prev.filter((r) => !idSets.journalEntries.has(r.id)));
    setBankTransactions((prev) => prev.filter((r) => !idSets.bankTransactions.has(r.id)));
    setNotifications((prev) => prev.filter((r) => !idSets.notifications.has(r.id)));
    setClientBudgets((prev) =>
      prev.filter((r) => !r.id || !idSets.clientBudgets.has(r.id))
    );
    setStaff((prev) => prev.filter((r) => !idSets.staff.has(r.id)));
    setClients((prev) => prev.filter((r) => !idSets.clients.has(r.id)));

    return { removedCount: scan.totalCount };
  }, [
    clients,
    staff,
    tasks,
    dutyLogs,
    invoices,
    expenses,
    journalEntries,
    bankTransactions,
    notifications,
    clientBudgets,
    user,
  ]);

  const exportWorkspaceBackupJson = useCallback(() => {
    return JSON.stringify(
      {
        app: 'Nexta Professional',
        exportedAt: new Date().toISOString(),
        accountEmail: user?.email || 'local-session',
        payrollPolicy,
        invoiceTemplate,
        complianceConfig,
        collections: {
          clients,
          staff,
          tasks,
          dutyLogs,
          invoices,
          expenses,
          journalEntries,
          bankTransactions,
          clientBudgets,
          notifications,
        },
      },
      null,
      2
    );
  }, [
    user?.email,
    payrollPolicy,
    invoiceTemplate,
    complianceConfig,
    clients,
    staff,
    tasks,
    dutyLogs,
    invoices,
    expenses,
    journalEntries,
    bankTransactions,
    clientBudgets,
    notifications,
  ]);

  // --- Admin User Access & Per-Module Permissions Management ---
  const saveUserAccess = useCallback(
    async (input: UserAccessInput) => {
      const normalizedEmail = normalizeEmail(input.email);
      if (!normalizedEmail) return;
      const accessId = emailToAccessId(normalizedEmail);
      const adminUid = user ? sanitizeId(user.uid) : 'local';
      const matchingUser = signedInUsers.find(
        (p) => normalizeEmail(p.email) === normalizedEmail
      );
      const linkedUid = input.linkedUid || matchingUser?.uid || '';
      const cleanRecord = sanitizeUserAccessRecord(
        {
          id: accessId,
          email: normalizedEmail,
          displayName: input.displayName,
          role: input.role,
          active: input.active,
          staffId: input.staffId || '',
          linkedUid,
          modules: input.modules,
          updatedBy: adminUid,
        },
        adminUid
      );

      setUserAccessList((prev) => {
        const exists = prev.some((r) => r.id === cleanRecord.id);
        const next = exists
          ? prev.map((r) => (r.id === cleanRecord.id ? cleanRecord : r))
          : [...prev, cleanRecord];
        next.sort((a, b) => a.displayName.localeCompare(b.displayName));
        if (!user) persistLocalUserAccessList(next);
        return next;
      });

      if (user && effectiveAccess.isAdmin) {
        try {
          const accessRef = doc(db, 'userAccess', cleanRecord.id);
          const accessSnap = await getDoc(accessRef);
          const batch = writeBatch(db);
          if (accessSnap.exists()) {
            batch.update(accessRef, {
              displayName: cleanRecord.displayName,
              role: cleanRecord.role,
              active: cleanRecord.active,
              staffId: cleanRecord.staffId,
              linkedUid: cleanRecord.linkedUid,
              modules: cleanRecord.modules,
              updatedBy: adminUid,
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.set(accessRef, {
              ...cleanRecord,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          if (linkedUid) {
            const safeLinkedUid = sanitizeId(linkedUid);
            const permRef = doc(db, 'userPermissions', safeLinkedUid);
            const permSnap = await getDoc(permRef);
            if (permSnap.exists()) {
              batch.update(permRef, {
                accessId: cleanRecord.id,
                role: cleanRecord.role,
                active: cleanRecord.active,
                modules: cleanRecord.modules,
                updatedBy: adminUid,
                updatedAt: serverTimestamp(),
              });
            } else {
              batch.set(permRef, {
                uid: safeLinkedUid,
                accessId: cleanRecord.id,
                email: cleanRecord.email,
                role: cleanRecord.role,
                active: cleanRecord.active,
                modules: cleanRecord.modules,
                updatedBy: adminUid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          }

          await batch.commit();

          // Keep /admins synced when bootstrapped admin promotes/demotes a linked user
          if (
            linkedUid &&
            normalizeEmail(user.email || '') === ADMIN_EMAIL &&
            user.emailVerified
          ) {
            const safeLinkedUid = sanitizeId(linkedUid);
            const adminRef = doc(db, 'admins', safeLinkedUid);
            if (cleanRecord.role === 'admin' && cleanRecord.active) {
              const adminSnap = await getDoc(adminRef);
              if (!adminSnap.exists()) {
                await setDoc(adminRef, {
                  uid: safeLinkedUid,
                  email: cleanRecord.email,
                  displayName: cleanRecord.displayName,
                  role: 'admin',
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
            } else {
              const adminSnap = await getDoc(adminRef);
              if (adminSnap.exists()) {
                await deleteDoc(adminRef);
              }
            }
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `userAccess/${cleanRecord.id}`);
        }
      }
    },
    [user, signedInUsers, effectiveAccess.isAdmin]
  );

  const toggleUserModule = useCallback(
    async (accessId: string, moduleKey: AccessModuleKey, enabled: boolean) => {
      const target = userAccessList.find((r) => r.id === accessId);
      if (!target || target.role === 'admin') return;
      await saveUserAccess({
        email: target.email,
        displayName: target.displayName,
        role: target.role,
        active: target.active,
        staffId: target.staffId,
        linkedUid: target.linkedUid,
        modules: {
          ...target.modules,
          [moduleKey]: enabled,
        },
      });
    },
    [userAccessList, saveUserAccess]
  );

  const toggleUserActive = useCallback(
    async (accessId: string, active: boolean) => {
      const target = userAccessList.find((r) => r.id === accessId);
      if (!target) return;
      await saveUserAccess({
        email: target.email,
        displayName: target.displayName,
        role: target.role,
        active,
        staffId: target.staffId,
        linkedUid: target.linkedUid,
        modules: target.modules,
      });
    },
    [userAccessList, saveUserAccess]
  );

  const updateUserRole = useCallback(
    async (accessId: string, role: UserRole) => {
      const target = userAccessList.find((r) => r.id === accessId);
      if (!target) return;
      await saveUserAccess({
        email: target.email,
        displayName: target.displayName,
        role,
        active: target.active,
        staffId: target.staffId,
        linkedUid: target.linkedUid,
        modules: getDefaultModulesForRole(role),
      });
    },
    [userAccessList, saveUserAccess]
  );

  const deleteUserAccess = useCallback(
    async (accessId: string) => {
      const target = userAccessList.find((r) => r.id === accessId);
      setUserAccessList((prev) => {
        const next = prev.filter((r) => r.id !== accessId);
        if (!user) persistLocalUserAccessList(next);
        return next;
      });
      if (user && effectiveAccess.isAdmin) {
        try {
          const batch = writeBatch(db);
          batch.delete(doc(db, 'userAccess', accessId));
          if (target?.linkedUid) {
            batch.delete(doc(db, 'userPermissions', sanitizeId(target.linkedUid)));
          }
          await batch.commit();
          if (
            target?.linkedUid &&
            normalizeEmail(user.email || '') === ADMIN_EMAIL &&
            user.emailVerified
          ) {
            const adminRef = doc(db, 'admins', sanitizeId(target.linkedUid));
            const snap = await getDoc(adminRef);
            if (snap.exists()) await deleteDoc(adminRef);
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `userAccess/${accessId}`);
        }
      }
    },
    [userAccessList, user, effectiveAccess.isAdmin]
  );

  // Auto-link any pre-added email invite once that staff member signs in via Google
  useEffect(() => {
    if (!user || !effectiveAccess.isAdmin || signedInUsers.length === 0 || userAccessList.length === 0) {
      return;
    }
    const pendingLinks = userAccessList.filter((rec) => {
      if (rec.linkedUid) return false;
      return signedInUsers.some((p) => normalizeEmail(p.email) === rec.email);
    });
    if (pendingLinks.length === 0) return;

    pendingLinks.forEach((rec) => {
      const matched = signedInUsers.find((p) => normalizeEmail(p.email) === rec.email);
      if (!matched) return;
      void saveUserAccess({
        email: rec.email,
        displayName: rec.displayName || matched.displayName,
        role: rec.role,
        active: rec.active,
        staffId: rec.staffId,
        linkedUid: matched.uid,
        modules: rec.modules,
      });
    });
  }, [user, effectiveAccess.isAdmin, signedInUsers, userAccessList, saveUserAccess]);

  const createUserWithCredentials = useCallback(
    async (
      input: CreateUserCredentialsInput
    ): Promise<{ ok: boolean; email?: string; error?: string }> => {
      const loginEmail = resolveLoginEmail(input.usernameOrEmail);
      if (!loginEmail) {
        return {
          ok: false,
          error: 'Enter a valid username (3–40 letters/numbers) or email address.',
        };
      }
      if (loginEmail === ADMIN_EMAIL) {
        return {
          ok: false,
          error: 'The primary admin account already has full access.',
        };
      }
      const pwError = validatePassword(input.password);
      if (pwError) {
        return { ok: false, error: pwError };
      }
      const cleanName =
        input.displayName.trim().slice(0, 100) || loginEmail.split('@')[0];

      if (!user || !effectiveAccess.isAdmin) {
        return {
          ok: false,
          error: 'Only an admin can create user login accounts.',
        };
      }

      try {
        const secondaryAuth = await getProvisioningAuth();
        const cred = await createUserWithEmailAndPassword(
          secondaryAuth,
          loginEmail,
          input.password
        );
        try {
          await updateProfile(cred.user, { displayName: cleanName });
        } catch {
          // Non-fatal profile display name update
        }
        if (!isSyntheticLoginEmail(loginEmail)) {
          try {
            await sendEmailVerification(cred.user);
          } catch {
            // Non-fatal verification email attempt
          }
        }
        const createdUid = cred.user.uid;
        await signOut(secondaryAuth);

        await saveUserAccess({
          email: loginEmail,
          displayName: cleanName,
          role: input.role,
          active: true,
          staffId: input.staffId || '',
          linkedUid: createdUid,
          modules:
            input.role === 'admin'
              ? getDefaultModulesForRole('admin')
              : input.modules,
        });

        return { ok: true, email: loginEmail };
      } catch (err) {
        return { ok: false, error: mapAuthErrorMessage(err) };
      }
    },
    [user, effectiveAccess.isAdmin, saveUserAccess]
  );

  const hasPasswordProvider = useMemo(
    () => Boolean(user?.providerData?.some((p) => p.providerId === 'password')),
    [user]
  );

  return {
    user,
    authReady,
    authError,
    clearAuthError,
    syncingCloud,
    cloudLoaded,
    hasPasswordProvider,
    signInWithGoogle,
    signInWithCredentials,
    sendPasswordReset,
    changeOwnPassword,
    logout,
    effectiveAccess,
    userAccessList,
    signedInUsers,
    saveUserAccess,
    createUserWithCredentials,
    toggleUserModule,
    toggleUserActive,
    updateUserRole,
    deleteUserAccess,
    staff,
    clients,
    tasks,
    dutyLogs,
    invoices,
    expenses,
    journalEntries,
    bankTransactions,
    clientBudgets,
    notifications,
    payrollPolicy,
    invoiceTemplate,
    complianceConfig,
    legacySeedCount: legacySeedScan.totalCount,
    legacySeedIdsByCollection: legacySeedScan.idsByCollection,
    purgeLegacyTestData,
    exportWorkspaceBackupJson,
    addStaff,
    editStaff,
    deleteStaff,
    addClient,
    editClient,
    deleteClient,
    addTask,
    editTask,
    deleteTask,
    updateTaskProgress,
    reassignTask,
    logGpsShift,
    editDutyLog,
    deleteDutyLog,
    reallocateStaffSite,
    updatePayrollPolicy,
    saveInvoiceTemplate,
    resetInvoiceTemplate,
    saveComplianceConfig,
    resetComplianceConfig,
    createInvoice,
    editInvoice,
    deleteInvoice,
    updateInvoiceStatus,
    addExpense,
    editExpense,
    deleteExpense,
    updateExpenseStatus,
    postJournalEntry,
    editJournalEntry,
    deleteJournalEntry,
    reverseJournalEntry,
    recordBankTransaction,
    editBankTransaction,
    deleteBankTransaction,
    reconcileBankTransaction,
    updateClientBudget,
    markNotificationRead,
    markAllNotificationsRead,
  };
}
