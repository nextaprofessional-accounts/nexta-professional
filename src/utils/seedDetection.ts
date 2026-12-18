/**
 * Pure utilities for detecting legacy sample/test records that may still exist
 * in an older Firestore workspace, and for generating dynamic current dates.
 *
 * CRITICAL SAFETY GUARANTEE:
 * Only exact historical sample document IDs (or their UID-suffixed variants)
 * are ever matched. User-created records use timestamp/random IDs (e.g.,
 * `client_1765...`, `staff_1765...`, `task_1765...`) and will NEVER match.
 */

export const LEGACY_SEED_ID_PREFIXES = {
  clients: [
    'client_meridian',
    'client_solstice',
    'client_veritas',
    'client_kestrel',
    'client_banyan',
  ],
  staff: [
    'staff_priya',
    'staff_arjun',
    'staff_meera',
    'staff_rohan',
  ],
  tasks: [
    'task_101',
    'task_102',
    'task_103',
    'task_104',
    'task_105',
    'task_106',
    'task_107',
    'task_108',
    'task_109',
    'task_110',
  ],
  dutyLogs: [
    'log_201',
    'log_202',
    'log_203',
    'log_204',
    'log_205',
    'log_206',
    'log_207',
    'log_208',
    'log_209',
    'log_210',
    'log_211',
    'log_212',
    'log_213',
    'log_214',
    'log_215',
    'log_216',
    'log_217',
    'log_218',
  ],
  invoices: [
    'inv_301',
    'inv_302',
    'inv_303',
    'inv_304',
    'inv_305',
  ],
  expenses: [
    'exp_401',
    'exp_402',
    'exp_403',
    'exp_404',
    'exp_405',
  ],
  journalEntries: [
    'jv_501',
    'jv_502',
    'jv_503',
  ],
  bankTransactions: [
    'tx_601',
    'tx_602',
    'tx_603',
    'tx_604',
    'tx_605',
    'tx_606',
    'tx_607',
    'tx_608',
  ],
  notifications: [
    'notif_1',
    'notif_2',
    'notif_3',
    'notif_4',
  ],
  clientBudgets: [
    'budget_client_meridian',
    'budget_client_solstice',
    'budget_client_veritas',
    'budget_client_kestrel',
    'budget_client_banyan',
  ],
} as const;

export type SeedCollectionKey = keyof typeof LEGACY_SEED_ID_PREFIXES;

const ALL_LEGACY_PREFIXES: readonly string[] = Object.values(LEGACY_SEED_ID_PREFIXES).flat();

/**
 * Returns true ONLY if `id` is an exact legacy seed document ID or a
 * `<legacyPrefix>_<uidSuffix>` variant created by the old workspace seeder.
 */
export function isLegacySeedDocId(id: string, collection?: SeedCollectionKey): boolean {
  if (!id || typeof id !== 'string') return false;
  const trimmed = id.trim();
  if (!trimmed) return false;

  const prefixes: readonly string[] = collection
    ? LEGACY_SEED_ID_PREFIXES[collection]
    : ALL_LEGACY_PREFIXES;

  return prefixes.some((prefix) => {
    if (trimmed === prefix) return true;
    if (!trimmed.startsWith(`${prefix}_`)) return false;
    const suffix = trimmed.slice(prefix.length + 1);
    return /^[a-zA-Z0-9]{4,32}$/.test(suffix);
  });
}

export interface LegacySeedScanInput {
  clients: ReadonlyArray<{ id: string }>;
  staff: ReadonlyArray<{ id: string }>;
  tasks: ReadonlyArray<{ id: string }>;
  dutyLogs: ReadonlyArray<{ id: string }>;
  invoices: ReadonlyArray<{ id: string }>;
  expenses: ReadonlyArray<{ id: string }>;
  journalEntries: ReadonlyArray<{ id: string }>;
  bankTransactions: ReadonlyArray<{ id: string }>;
  notifications: ReadonlyArray<{ id: string }>;
  clientBudgets?: ReadonlyArray<{ id?: string }>;
}

export interface LegacySeedScanResult {
  totalCount: number;
  idsByCollection: Record<SeedCollectionKey, string[]>;
}

/**
 * Scans loaded collections and returns ONLY the exact legacy seed document IDs
 * per collection, leaving every real user-created document completely untouched.
 */
export function findLegacySeedRecords(input: LegacySeedScanInput): LegacySeedScanResult {
  const idsByCollection: Record<SeedCollectionKey, string[]> = {
    clients: input.clients.filter((r) => isLegacySeedDocId(r.id, 'clients')).map((r) => r.id),
    staff: input.staff.filter((r) => isLegacySeedDocId(r.id, 'staff')).map((r) => r.id),
    tasks: input.tasks.filter((r) => isLegacySeedDocId(r.id, 'tasks')).map((r) => r.id),
    dutyLogs: input.dutyLogs.filter((r) => isLegacySeedDocId(r.id, 'dutyLogs')).map((r) => r.id),
    invoices: input.invoices.filter((r) => isLegacySeedDocId(r.id, 'invoices')).map((r) => r.id),
    expenses: input.expenses.filter((r) => isLegacySeedDocId(r.id, 'expenses')).map((r) => r.id),
    journalEntries: input.journalEntries
      .filter((r) => isLegacySeedDocId(r.id, 'journalEntries'))
      .map((r) => r.id),
    bankTransactions: input.bankTransactions
      .filter((r) => isLegacySeedDocId(r.id, 'bankTransactions'))
      .map((r) => r.id),
    notifications: input.notifications
      .filter((r) => isLegacySeedDocId(r.id, 'notifications'))
      .map((r) => r.id),
    clientBudgets: (input.clientBudgets ?? [])
      .map((r) => r.id)
      .filter((id): id is string => Boolean(id && isLegacySeedDocId(id, 'clientBudgets'))),
  };

  const totalCount = Object.values(idsByCollection).reduce((sum, list) => sum + list.length, 0);
  return { totalCount, idsByCollection };
}

/**
 * Returns local calendar date as YYYY-MM-DD (avoids UTC midnight drift).
 */
export function todayIsoDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns local calendar month key as YYYY-MM.
 */
export function currentMonthKey(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

/**
 * Adds N calendar days to a YYYY-MM-DD string and returns YYYY-MM-DD.
 */
export function addDaysIsoDate(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + days);
  return todayIsoDate(dt);
}

/**
 * Returns the last calendar day of a YYYY-MM month key as YYYY-MM-DD.
 */
export function endOfMonthIsoDate(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return todayIsoDate();
  const lastDay = new Date(y, m, 0);
  return todayIsoDate(lastDay);
}
