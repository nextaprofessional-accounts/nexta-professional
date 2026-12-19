import {
  ClientSite,
  ComplianceCheckItem,
  ComplianceConfig,
  ComplianceFrequency,
  ComplianceTdsOption,
  GstMode,
  WorkType,
} from '../types';

export const WORK_TYPES: WorkType[] = [
  'GST & Tax Filing',
  'Statutory Audit',
  'Bookkeeping & Ledger',
  'Payroll Reconciliation',
  'MIS & Advisory',
];

export const COMPLIANCE_LIMITS = {
  maxTdsOptions: 15,
  maxComplianceItems: 20,
  sectionMax: 24,
  labelMax: 80,
  sacCodeMax: 16,
  itemLabelMax: 100,
} as const;

export const DEFAULT_TDS_OPTIONS: ComplianceTdsOption[] = [
  { id: 'tds_none', section: 'Exempt', label: 'No TDS Deduction', ratePct: 0 },
  {
    id: 'tds_194j_prof',
    section: '194J',
    label: 'Professional Services (CA / Audit / Legal)',
    ratePct: 10,
  },
  {
    id: 'tds_194j_tech',
    section: '194J(b)',
    label: 'Technical / Advisory Services',
    ratePct: 2,
  },
  {
    id: 'tds_194c_ind',
    section: '194C',
    label: 'Contractor — Individual / HUF',
    ratePct: 1,
  },
  {
    id: 'tds_194c_co',
    section: '194C',
    label: 'Contractor — Company / Firm',
    ratePct: 2,
  },
  {
    id: 'tds_194h',
    section: '194H',
    label: 'Commission or Brokerage',
    ratePct: 5,
  },
];

export const DEFAULT_COMPLIANCE_ITEMS: ComplianceCheckItem[] = [
  { id: 'cmp_gstr1', label: 'GSTR-1 Outward Sales Filing', frequency: 'Monthly', dueDay: 11, enabled: true },
  { id: 'cmp_gstr3b', label: 'GSTR-3B Summary & Tax Payment', frequency: 'Monthly', dueDay: 20, enabled: true },
  { id: 'cmp_tds_pay', label: 'TDS Challan Deposit (281)', frequency: 'Monthly', dueDay: 7, enabled: true },
  { id: 'cmp_tds_ret', label: 'TDS Quarterly Return (26Q / 24Q)', frequency: 'Quarterly', dueDay: 31, enabled: true },
  { id: 'cmp_pf_esi', label: 'PF / ESI / PT Statutory Payment', frequency: 'Monthly', dueDay: 15, enabled: true },
  { id: 'cmp_adv_tax', label: 'Advance Income Tax Installment', frequency: 'Quarterly', dueDay: 15, enabled: false },
];

export function createDefaultComplianceConfig(
  managerId = 'local'
): ComplianceConfig {
  const safeMgr = managerId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'local';
  return {
    id: `cmp_cfg_${safeMgr.slice(0, 16)}`,
    managerId: safeMgr,
    gstEnabled: true,
    gstRatePct: 18,
    gstMode: 'cgst_sgst',
    sacCode: '998221',
    tdsEnabled: true,
    defaultTdsOptionId: 'tds_194j_prof',
    tdsOptions: DEFAULT_TDS_OPTIONS.map((o) => ({ ...o })),
    incomeTaxRatePct: 25,
    complianceItems: DEFAULT_COMPLIANCE_ITEMS.map((c) => ({ ...c })),
  };
}

function safeId(raw: unknown, fallback: string): string {
  if (typeof raw === 'string') {
    const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
    if (cleaned.length >= 1) return cleaned;
  }
  return fallback;
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (Number.isNaN(n) || !Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Number(n.toFixed(2))));
}

function clampStr(val: unknown, max: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback.slice(0, max);
  return val.trim().slice(0, max);
}

function normalizeGstMode(val: unknown): GstMode {
  return val === 'igst' ? 'igst' : 'cgst_sgst';
}

function normalizeFrequency(val: unknown): ComplianceFrequency {
  if (val === 'Quarterly' || val === 'Annual') return val;
  return 'Monthly';
}

/**
 * Sanitizes and clamps a ComplianceConfig so every field matches
 * `firebase-blueprint.json` and `firestore.rules` strictly.
 */
export function sanitizeComplianceConfig(
  input: Partial<ComplianceConfig>,
  managerId = 'local'
): ComplianceConfig {
  const base = createDefaultComplianceConfig(managerId);

  const rawTdsOptions = Array.isArray(input.tdsOptions) && input.tdsOptions.length > 0
    ? input.tdsOptions
    : base.tdsOptions;

  const seenTdsIds = new Set<string>();
  const tdsOptions: ComplianceTdsOption[] = [];
  for (let i = 0; i < rawTdsOptions.length && tdsOptions.length < COMPLIANCE_LIMITS.maxTdsOptions; i++) {
    const item = rawTdsOptions[i];
    if (!item || typeof item !== 'object') continue;
    const id = safeId(item.id, `tds_opt_${i + 1}`);
    if (seenTdsIds.has(id)) continue;
    seenTdsIds.add(id);
    const label = clampStr(item.label, COMPLIANCE_LIMITS.labelMax);
    const section = clampStr(item.section, COMPLIANCE_LIMITS.sectionMax, 'Custom') || 'Custom';
    if (!label) continue;
    tdsOptions.push({
      id,
      section,
      label,
      ratePct: clampNum(item.ratePct, 0, 30, 0),
    });
  }
  if (tdsOptions.length === 0) {
    tdsOptions.push(...base.tdsOptions.map((o) => ({ ...o })));
  }

  const rawItems = Array.isArray(input.complianceItems)
    ? input.complianceItems
    : base.complianceItems;
  const seenItemIds = new Set<string>();
  const complianceItems: ComplianceCheckItem[] = [];
  for (let i = 0; i < rawItems.length && complianceItems.length < COMPLIANCE_LIMITS.maxComplianceItems; i++) {
    const item = rawItems[i];
    if (!item || typeof item !== 'object') continue;
    const id = safeId(item.id, `cmp_item_${i + 1}`);
    if (seenItemIds.has(id)) continue;
    seenItemIds.add(id);
    const label = clampStr(item.label, COMPLIANCE_LIMITS.itemLabelMax);
    if (!label) continue;
    complianceItems.push({
      id,
      label,
      frequency: normalizeFrequency(item.frequency),
      dueDay: Math.round(clampNum(item.dueDay, 1, 31, 15)),
      enabled: typeof item.enabled === 'boolean' ? item.enabled : true,
    });
  }

  const requestedDefaultId =
    typeof input.defaultTdsOptionId === 'string' ? input.defaultTdsOptionId : base.defaultTdsOptionId;
  const defaultTdsOptionId = tdsOptions.some((o) => o.id === requestedDefaultId)
    ? requestedDefaultId
    : tdsOptions[0].id;

  return {
    id: safeId(input.id, base.id),
    managerId: base.managerId,
    gstEnabled: typeof input.gstEnabled === 'boolean' ? input.gstEnabled : base.gstEnabled,
    gstRatePct: clampNum(input.gstRatePct, 0, 28, base.gstRatePct),
    gstMode: normalizeGstMode(input.gstMode),
    sacCode: clampStr(input.sacCode, COMPLIANCE_LIMITS.sacCodeMax, base.sacCode) || base.sacCode,
    tdsEnabled: typeof input.tdsEnabled === 'boolean' ? input.tdsEnabled : base.tdsEnabled,
    defaultTdsOptionId,
    tdsOptions,
    incomeTaxRatePct: clampNum(input.incomeTaxRatePct, 0, 50, base.incomeTaxRatePct),
    complianceItems,
  };
}

export function getActiveDefaultTdsOption(
  config: ComplianceConfig
): ComplianceTdsOption {
  if (!config.tdsEnabled) {
    return (
      config.tdsOptions.find((o) => o.ratePct === 0) || {
        id: 'tds_disabled',
        section: 'Exempt',
        label: 'No TDS Deduction',
        ratePct: 0,
      }
    );
  }
  return (
    config.tdsOptions.find((o) => o.id === config.defaultTdsOptionId) ||
    config.tdsOptions[0] ||
    DEFAULT_TDS_OPTIONS[0]
  );
}

export function getDefaultBillingTaxRates(config: ComplianceConfig): {
  gstRatePct: number;
  tdsRatePct: number;
  tdsSection: string;
  tdsOptionId: string;
} {
  const tdsOpt = getActiveDefaultTdsOption(config);
  return {
    gstRatePct: config.gstEnabled ? config.gstRatePct : 0,
    tdsRatePct: config.tdsEnabled ? tdsOpt.ratePct : 0,
    tdsSection: config.tdsEnabled ? tdsOpt.section : 'Exempt',
    tdsOptionId: tdsOpt.id,
  };
}

export function findTdsOptionByRate(
  config: ComplianceConfig,
  ratePct: number
): ComplianceTdsOption | undefined {
  return config.tdsOptions.find(
    (o) => Math.abs(o.ratePct - ratePct) < 0.01
  );
}

export function getClientTaskCategories(client?: ClientSite): WorkType[] {
  if (!client) return [];
  if (Array.isArray(client.workCategories) && client.workCategories.length > 0) {
    return Array.from(new Set(client.workCategories));
  }
  return client.workCategory ? [client.workCategory] : [];
}

export function formatClientDefaultScope(client?: ClientSite): string {
  const cats = getClientTaskCategories(client);
  if (cats.length === 0) return 'Professional Services Retainer';
  return cats.join(', ');
}
