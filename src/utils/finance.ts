import {
  BankAccountId,
  BankAccountSummary,
  BankTransaction,
  CashflowBucket,
  ChartOfAccount,
  ClientBudgetConfig,
  ClientBudgetVarianceRow,
  ClientInvoice,
  ClientProfitabilityRow,
  ClientSite,
  DetailedIncomeStatement,
  DutyLog,
  FinanceExpense,
  FinanceSummaryMetrics,
  JournalEntry,
  PayableLedgerEntry,
  PayablePartySummary,
  ReceivableLedgerEntry,
  ReceivablePartySummary,
  ServiceLineRevenueRow,
  StaffMember,
  StaffPayrollRecord,
  TrialBalanceReport,
  TrialBalanceRow,
  WorkType,
} from '../types';
import { escapeCsvCell } from './calculations';
import { currentMonthKey, endOfMonthIsoDate, todayIsoDate } from './seedDetection';

export const CHART_OF_ACCOUNTS: ChartOfAccount[] = [
  { code: '1010', name: 'HDFC Corporate Current A/c', type: 'Asset', normalBalance: 'debit', openingBalance: 0 },
  { code: '1020', name: 'ICICI Operating & Payroll A/c', type: 'Asset', normalBalance: 'debit', openingBalance: 0 },
  { code: '1030', name: 'Petty Cash Imprest', type: 'Asset', normalBalance: 'debit', openingBalance: 0 },
  { code: '1100', name: 'Accounts Receivable (Clients)', type: 'Asset', normalBalance: 'debit', openingBalance: 0 },
  { code: '1210', name: 'TDS Receivable (Sec 194J)', type: 'Asset', normalBalance: 'debit', openingBalance: 0 },
  { code: '1220', name: 'GST Input Tax Credit (ITC)', type: 'Asset', normalBalance: 'debit', openingBalance: 0 },
  { code: '2100', name: 'Output GST Payable', type: 'Liability', normalBalance: 'credit', openingBalance: 0 },
  { code: '2200', name: 'Payroll & Statutory Payable', type: 'Liability', normalBalance: 'credit', openingBalance: 0 },
  { code: '2300', name: 'Staff Reimbursements Payable', type: 'Liability', normalBalance: 'credit', openingBalance: 0 },
  { code: '3000', name: "Partners' Capital & Reserves", type: 'Equity', normalBalance: 'credit', openingBalance: 0 },
  { code: '4100', name: 'Statutory Audit & Assurance Fees', type: 'Revenue', normalBalance: 'credit', openingBalance: 0 },
  { code: '4200', name: 'GST & Tax Advisory Fees', type: 'Revenue', normalBalance: 'credit', openingBalance: 0 },
  { code: '4300', name: 'Payroll, Bookkeeping & MIS Fees', type: 'Revenue', normalBalance: 'credit', openingBalance: 0 },
  { code: '5100', name: 'Staff Salaries, Site Pay & Bonuses', type: 'Expense', normalBalance: 'debit', openingBalance: 0 },
  { code: '5200', name: 'Audit Software & Cloud Tools', type: 'Expense', normalBalance: 'debit', openingBalance: 0 },
  { code: '5300', name: 'Site Conveyance & Field Travel', type: 'Expense', normalBalance: 'debit', openingBalance: 0 },
  { code: '5400', name: 'Statutory Filing & Office Ops', type: 'Expense', normalBalance: 'debit', openingBalance: 0 },
];

export const BANK_ACCOUNT_META: Record<
  BankAccountId,
  { name: string; masked: string; openingBalance: number }
> = {
  bank_hdfc: {
    name: 'HDFC Corporate Current A/c',
    masked: 'Primary A/c',
    openingBalance: 0,
  },
  bank_icici: {
    name: 'ICICI Operating & Payroll A/c',
    masked: 'Operating A/c',
    openingBalance: 0,
  },
  cash_petty: {
    name: 'Petty Cash Imprest',
    masked: 'HQ Vault',
    openingBalance: 0,
  },
};

export function getAccountNameByCode(code: string): string {
  return CHART_OF_ACCOUNTS.find((a) => a.code === code)?.name || `Account ${code}`;
}

/**
 * Calculates GST (18% standard professional services), TDS (Sec 194J 10%), gross billed amount,
 * and net cash receivable after TDS deduction.
 */
export function calculateInvoiceTotals(
  subtotal: number,
  gstRatePct = 18,
  tdsRatePct = 10
): {
  subtotal: number;
  gstAmount: number;
  tdsAmount: number;
  totalAmount: number;
  netReceivable: number;
} {
  const cleanSubtotal = Math.max(0, Math.round(subtotal));
  const cleanGstRate = Math.max(0, Math.min(28, gstRatePct));
  const cleanTdsRate = Math.max(0, Math.min(30, tdsRatePct));

  const gstAmount = Math.round(cleanSubtotal * (cleanGstRate / 100));
  const totalAmount = cleanSubtotal + gstAmount;
  const tdsAmount = Math.round(cleanSubtotal * (cleanTdsRate / 100));
  const netReceivable = Math.max(0, totalAmount - tdsAmount);

  return {
    subtotal: cleanSubtotal,
    gstAmount,
    tdsAmount,
    totalAmount,
    netReceivable,
  };
}

/**
 * Computes overdue days past invoice dueDate relative to referenceDate (YYYY-MM-DD).
 */
export function calculateDaysPastDue(
  dueDate: string,
  status: ClientInvoice['status'],
  referenceDate = todayIsoDate()
): number {
  if (status === 'paid' || status === 'draft') return 0;
  const dueMs = Date.parse(`${dueDate}T00:00:00Z`);
  const refMs = Date.parse(`${referenceDate}T00:00:00Z`);
  if (Number.isNaN(dueMs) || Number.isNaN(refMs)) return 0;
  const diffDays = Math.floor((refMs - dueMs) / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
}

export interface ArAgingBuckets {
  current: number;
  days1To30: number;
  days31To60: number;
  days60Plus: number;
  totalOutstanding: number;
}

/**
 * Groups unpaid (sent / overdue) invoices into standard Accounts Receivable aging buckets.
 */
export function summarizeArAging(
  invoices: ClientInvoice[],
  referenceDate = todayIsoDate()
): ArAgingBuckets {
  const buckets: ArAgingBuckets = {
    current: 0,
    days1To30: 0,
    days31To60: 0,
    days60Plus: 0,
    totalOutstanding: 0,
  };

  for (const inv of invoices) {
    if (inv.status === 'paid' || inv.status === 'draft') continue;
    const days = calculateDaysPastDue(inv.dueDate, inv.status, referenceDate);
    if (days === 0) {
      buckets.current += inv.netReceivable;
    } else if (days <= 30) {
      buckets.days1To30 += inv.netReceivable;
    } else if (days <= 60) {
      buckets.days31To60 += inv.netReceivable;
    } else {
      buckets.days60Plus += inv.netReceivable;
    }
    buckets.totalOutstanding += inv.netReceivable;
  }

  return buckets;
}

/**
 * Computes per-client financial profitability by matching billed revenue against direct staff site labor
 * (dutyLogs × hourlyRate) and approved/reimbursed client-linked expenses.
 */
export function calculateClientProfitability(
  clients: ClientSite[],
  invoices: ClientInvoice[],
  dutyLogs: DutyLog[],
  staffList: StaffMember[],
  expenses: FinanceExpense[]
): ClientProfitabilityRow[] {
  const staffRateById: Record<string, number> = {};
  for (const s of staffList) {
    staffRateById[s.id] = s.hourlyRate;
  }

  return clients.map((client) => {
    const clientInvoices = invoices.filter(
      (inv) => inv.clientId === client.id && inv.status !== 'draft'
    );
    const billedRevenue = clientInvoices.reduce(
      (sum, inv) => sum + inv.subtotal,
      0
    );
    const collectedCash = clientInvoices
      .filter((inv) => inv.status === 'paid')
      .reduce((sum, inv) => sum + inv.netReceivable, 0);

    const clientLogs = dutyLogs.filter((l) => l.clientId === client.id);
    const loggedHours = Number(
      clientLogs.reduce((sum, l) => sum + l.hoursWorked, 0).toFixed(1)
    );
    const directLaborCost = Math.round(
      clientLogs.reduce(
        (sum, l) => sum + l.hoursWorked * (staffRateById[l.staffId] ?? 400),
        0
      )
    );

    const clientExpenses = expenses.filter(
      (e) =>
        e.clientId === client.id &&
        (e.status === 'approved' || e.status === 'reimbursed')
    );
    const directExpenseCost = clientExpenses.reduce(
      (sum, e) => sum + e.amount,
      0
    );

    const totalDirectCost = directLaborCost + directExpenseCost;
    const grossProfit = billedRevenue - totalDirectCost;
    const marginPct =
      billedRevenue > 0
        ? Math.round((grossProfit / billedRevenue) * 100)
        : 0;
    const effectiveHourlyYield =
      loggedHours > 0 ? Math.round(billedRevenue / loggedHours) : 0;

    return {
      clientId: client.id,
      clientName: client.name,
      siteCode: client.siteCode,
      workCategory: client.workCategory,
      loggedHours,
      billedRevenue,
      collectedCash,
      directLaborCost,
      directExpenseCost,
      grossProfit,
      marginPct,
      effectiveHourlyYield,
    };
  });
}

/**
 * Aggregates firm-wide P&L, cash collection, payroll burn, operating expenses, and GST/TDS tax position.
 */
export function calculateFinanceSummary(
  invoices: ClientInvoice[],
  expenses: FinanceExpense[],
  payrollRecords: StaffPayrollRecord[]
): FinanceSummaryMetrics {
  const activeInvoices = invoices.filter((i) => i.status !== 'draft');
  const totalRevenueExclGst = activeInvoices.reduce(
    (sum, i) => sum + i.subtotal,
    0
  );
  const totalBilledInclGst = activeInvoices.reduce(
    (sum, i) => sum + i.totalAmount,
    0
  );
  const totalCollected = activeInvoices
    .filter((i) => i.status === 'paid')
    .reduce((sum, i) => sum + i.netReceivable, 0);
  const totalReceivable = activeInvoices
    .filter((i) => i.status === 'sent' || i.status === 'overdue')
    .reduce((sum, i) => sum + i.netReceivable, 0);
  const overdueReceivable = activeInvoices
    .filter((i) => i.status === 'overdue')
    .reduce((sum, i) => sum + i.netReceivable, 0);

  const totalPayrollCost = payrollRecords.reduce(
    (sum, r) => sum + r.grossSalary,
    0
  );

  const approvedExpenses = expenses.filter(
    (e) => e.status === 'approved' || e.status === 'reimbursed'
  );
  const pendingExpenseCount = expenses.filter(
    (e) => e.status === 'pending'
  ).length;
  const pendingExpenseAmount = expenses
    .filter((e) => e.status === 'pending')
    .reduce((sum, e) => sum + e.amount, 0);
  const totalOperatingExpenses = approvedExpenses.reduce(
    (sum, e) => sum + e.amount,
    0
  );

  const outputGstTotal = activeInvoices.reduce(
    (sum, i) => sum + i.gstAmount,
    0
  );
  const inputGstCredit = approvedExpenses.reduce(
    (sum, e) => sum + e.gstItcAmount,
    0
  );
  const netGstPayable = Math.max(0, outputGstTotal - inputGstCredit);
  const tdsReceivableTotal = activeInvoices.reduce(
    (sum, i) => sum + i.tdsAmount,
    0
  );

  const totalOperatingOutflow = totalPayrollCost + totalOperatingExpenses;
  const netOperatingProfit = totalRevenueExclGst - totalOperatingOutflow;
  const netMarginPct =
    totalRevenueExclGst > 0
      ? Math.round((netOperatingProfit / totalRevenueExclGst) * 100)
      : 0;

  const totalExpectedNetCash = activeInvoices.reduce(
    (sum, i) => sum + i.netReceivable,
    0
  );
  const collectionRatePct =
    totalExpectedNetCash > 0
      ? Math.round((totalCollected / totalExpectedNetCash) * 100)
      : 0;

  return {
    totalRevenueExclGst,
    totalBilledInclGst,
    totalCollected,
    totalReceivable,
    overdueReceivable,
    collectionRatePct,
    totalPayrollCost,
    totalOperatingExpenses,
    totalOperatingOutflow,
    pendingExpenseCount,
    pendingExpenseAmount,
    netOperatingProfit,
    netMarginPct,
    outputGstTotal,
    inputGstCredit,
    netGstPayable,
    tdsReceivableTotal,
  };
}

/**
 * Generates an audit-ready GST & Client Invoices CSV register.
 */
export function generateInvoicesCsv(invoices: ClientInvoice[]): string {
  const headers = [
    'Invoice Number',
    'Client Name',
    'Billing Month',
    'Work Scope',
    'Billable Hours',
    'Subtotal (INR)',
    'GST %',
    'GST Amount (INR)',
    'Gross Billed (INR)',
    'TDS %',
    'TDS Deducted (INR)',
    'Net Receivable (INR)',
    'Status',
    'Issue Date',
    'Due Date',
    'Paid Date',
  ];

  const rows = invoices.map((inv) => [
    inv.invoiceNumber,
    inv.clientName,
    inv.billingMonth,
    inv.workScope,
    inv.billableHours,
    inv.subtotal,
    inv.gstRatePct,
    inv.gstAmount,
    inv.totalAmount,
    inv.tdsRatePct,
    inv.tdsAmount,
    inv.netReceivable,
    inv.status,
    inv.issueDate,
    inv.dueDate,
    inv.paidDate || '',
  ]);

  return [headers, ...rows]
    .map((r) => r.map(escapeCsvCell).join(','))
    .join('\n');
}

/**
 * Generates a Client Engagement Profitability & Margin CSV report.
 */
export function generateProfitabilityCsv(
  rows: ClientProfitabilityRow[]
): string {
  const headers = [
    'Site Code',
    'Client Name',
    'Work Category',
    'Logged Site Hours',
    'Billed Revenue Excl GST (INR)',
    'Direct Staff Labor Cost (INR)',
    'Direct Expenses (INR)',
    'Gross Profit (INR)',
    'Gross Margin (%)',
    'Effective Hourly Yield (INR/hr)',
  ];

  const dataRows = rows.map((r) => [
    r.siteCode,
    r.clientName,
    r.workCategory,
    r.loggedHours,
    r.billedRevenue,
    r.directLaborCost,
    r.directExpenseCost,
    r.grossProfit,
    r.marginPct,
    r.effectiveHourlyYield,
  ]);

  return [headers, ...dataRows]
    .map((r) => r.map(escapeCsvCell).join(','))
    .join('\n');
}

function getRevenueAccountForCategory(workCategory?: WorkType): {
  code: string;
  name: string;
} {
  if (workCategory === 'Statutory Audit') {
    return { code: '4100', name: getAccountNameByCode('4100') };
  }
  if (workCategory === 'GST & Tax Filing') {
    return { code: '4200', name: getAccountNameByCode('4200') };
  }
  return { code: '4300', name: getAccountNameByCode('4300') };
}

function getExpenseAccountForCategory(category: FinanceExpense['category']): {
  code: string;
  name: string;
} {
  if (category === 'Audit Software') {
    return { code: '5200', name: getAccountNameByCode('5200') };
  }
  if (category === 'Site Travel' || category === 'Client Reimbursement') {
    return { code: '5300', name: getAccountNameByCode('5300') };
  }
  return { code: '5400', name: getAccountNameByCode('5400') };
}

/**
 * Constructs a formal CA-firm Monthly Profit & Loss (Income) Statement reconciling
 * service-line revenue, direct engagement labor & expenses, unallocated payroll overhead,
 * EBITDA, statutory income tax provision (25% Sec 115BAA), and Profit After Tax (PAT).
 */
export function buildDetailedIncomeStatement(
  clients: ClientSite[],
  invoices: ClientInvoice[],
  dutyLogs: DutyLog[],
  staffList: StaffMember[],
  expenses: FinanceExpense[],
  payrollRecords: StaffPayrollRecord[],
  estimatedTaxRatePct = 25
): DetailedIncomeStatement {
  const clientById: Record<string, ClientSite> = {};
  for (const c of clients) {
    clientById[c.id] = c;
  }

  const activeInvoices = invoices.filter((i) => i.status !== 'draft');
  const totalRevenue = activeInvoices.reduce((s, i) => s + i.subtotal, 0);

  const serviceLineMap: Record<
    WorkType,
    { count: number; rev: number; gst: number }
  > = {
    'Statutory Audit': { count: 0, rev: 0, gst: 0 },
    'GST & Tax Filing': { count: 0, rev: 0, gst: 0 },
    'Payroll Reconciliation': { count: 0, rev: 0, gst: 0 },
    'Bookkeeping & Ledger': { count: 0, rev: 0, gst: 0 },
    'MIS & Advisory': { count: 0, rev: 0, gst: 0 },
  };

  for (const inv of activeInvoices) {
    const cat: WorkType =
      clientById[inv.clientId]?.workCategory || 'MIS & Advisory';
    serviceLineMap[cat].count += 1;
    serviceLineMap[cat].rev += inv.subtotal;
    serviceLineMap[cat].gst += inv.gstAmount;
  }

  const serviceLineRevenue: ServiceLineRevenueRow[] = (
    Object.entries(serviceLineMap) as Array<
      [WorkType, { count: number; rev: number; gst: number }]
    >
  )
    .filter(([, v]) => v.count > 0 || v.rev > 0)
    .map(([serviceLine, v]) => ({
      serviceLine,
      invoiceCount: v.count,
      revenueExclGst: v.rev,
      gstAmount: v.gst,
      sharePct: totalRevenue > 0 ? Math.round((v.rev / totalRevenue) * 100) : 0,
    }))
    .sort((a, b) => b.revenueExclGst - a.revenueExclGst);

  const staffRateById: Record<string, number> = {};
  for (const s of staffList) {
    staffRateById[s.id] = s.hourlyRate;
  }

  const directSiteLabor = Math.round(
    dutyLogs.reduce(
      (sum, l) => sum + l.hoursWorked * (staffRateById[l.staffId] ?? 400),
      0
    )
  );

  const approvedExpenses = expenses.filter(
    (e) => e.status === 'approved' || e.status === 'reimbursed'
  );
  const directClientExpenses = approvedExpenses
    .filter(
      (e) =>
        e.category === 'Site Travel' ||
        e.category === 'Client Reimbursement' ||
        e.category === 'Statutory & Filing'
    )
    .reduce((sum, e) => sum + e.amount, 0);

  const firmOperatingExpenses = approvedExpenses
    .filter(
      (e) => e.category === 'Audit Software' || e.category === 'Office Ops'
    )
    .reduce((sum, e) => sum + e.amount, 0);

  const totalDirectCost = directSiteLabor + directClientExpenses;
  const grossProfit = totalRevenue - totalDirectCost;
  const grossMarginPct =
    totalRevenue > 0 ? Math.round((grossProfit / totalRevenue) * 100) : 0;

  const totalGrossPayroll = payrollRecords.reduce(
    (sum, r) => sum + r.grossSalary,
    0
  );
  const payrollOverhead = Math.max(0, totalGrossPayroll - directSiteLabor);
  const totalIndirectExpenses = payrollOverhead + firmOperatingExpenses;

  const ebitda = grossProfit - totalIndirectExpenses;
  const ebitdaMarginPct =
    totalRevenue > 0 ? Math.round((ebitda / totalRevenue) * 100) : 0;

  const estimatedTaxProvision =
    ebitda > 0 ? Math.round(ebitda * (estimatedTaxRatePct / 100)) : 0;
  const profitAfterTax = ebitda - estimatedTaxProvision;
  const patMarginPct =
    totalRevenue > 0 ? Math.round((profitAfterTax / totalRevenue) * 100) : 0;

  return {
    serviceLineRevenue,
    totalRevenue,
    directSiteLabor,
    directClientExpenses,
    totalDirectCost,
    grossProfit,
    grossMarginPct,
    payrollOverhead,
    firmOperatingExpenses,
    totalIndirectExpenses,
    ebitda,
    ebitdaMarginPct,
    estimatedTaxRatePct,
    estimatedTaxProvision,
    profitAfterTax,
    patMarginPct,
  };
}

/**
 * Generates system-derived double-entry journal postings from Invoices, Collections,
 * Approved Expenses, and Monthly Payroll, then merges them with manual Journal Vouchers
 * and builds a mathematically balanced Trial Balance.
 */
export function buildGeneralLedgerAndTrialBalance(
  clients: ClientSite[],
  invoices: ClientInvoice[],
  expenses: FinanceExpense[],
  payrollRecords: StaffPayrollRecord[],
  manualEntries: JournalEntry[],
  tdsSectionLabel = '194J'
): {
  allEntries: JournalEntry[];
  trialBalance: TrialBalanceReport;
} {
  const clientById: Record<string, ClientSite> = {};
  for (const c of clients) {
    clientById[c.id] = c;
  }

  const systemEntries: JournalEntry[] = [];
  let sysSeq = 1;

  for (const inv of invoices) {
    if (inv.status === 'draft') continue;
    const revAcc = getRevenueAccountForCategory(
      clientById[inv.clientId]?.workCategory
    );

    // 1. Professional fee billing: Dr Accounts Receivable / Cr Service Revenue
    if (inv.subtotal > 0) {
      systemEntries.push({
        id: `sys_inv_fee_${inv.id}`,
        voucherNumber: `AUTO-JV-${String(sysSeq++).padStart(3, '0')}`,
        entryDate: inv.issueDate,
        narration: `Invoice ${inv.invoiceNumber} professional fee — ${inv.workScope}`,
        debitAccountCode: '1100',
        debitAccountName: getAccountNameByCode('1100'),
        creditAccountCode: revAcc.code,
        creditAccountName: revAcc.name,
        amount: inv.subtotal,
        referenceType: 'invoice',
        clientId: inv.clientId,
        clientName: inv.clientName,
        status: 'posted',
        isSystemGenerated: true,
        managerId: inv.managerId,
      });
    }

    // 2. Output GST billing: Dr Accounts Receivable / Cr Output GST Payable
    if (inv.gstAmount > 0) {
      systemEntries.push({
        id: `sys_inv_gst_${inv.id}`,
        voucherNumber: `AUTO-JV-${String(sysSeq++).padStart(3, '0')}`,
        entryDate: inv.issueDate,
        narration: `Output GST (${inv.gstRatePct}%) on ${inv.invoiceNumber}`,
        debitAccountCode: '1100',
        debitAccountName: getAccountNameByCode('1100'),
        creditAccountCode: '2100',
        creditAccountName: getAccountNameByCode('2100'),
        amount: inv.gstAmount,
        referenceType: 'tax',
        clientId: inv.clientId,
        clientName: inv.clientName,
        status: 'posted',
        isSystemGenerated: true,
        managerId: inv.managerId,
      });
    }

    // 3. TDS deduction credit: Dr TDS Receivable / Cr Accounts Receivable
    if (inv.tdsAmount > 0) {
      systemEntries.push({
        id: `sys_inv_tds_${inv.id}`,
        voucherNumber: `AUTO-JV-${String(sysSeq++).padStart(3, '0')}`,
        entryDate: inv.issueDate,
        narration: `TDS Sec ${tdsSectionLabel} (${inv.tdsRatePct}%) deducted on ${inv.invoiceNumber}`,
        debitAccountCode: '1210',
        debitAccountName: getAccountNameByCode('1210'),
        creditAccountCode: '1100',
        creditAccountName: getAccountNameByCode('1100'),
        amount: inv.tdsAmount,
        referenceType: 'tax',
        clientId: inv.clientId,
        clientName: inv.clientName,
        status: 'posted',
        isSystemGenerated: true,
        managerId: inv.managerId,
      });
    }

    // 4. Cash collection for paid invoices: Dr HDFC Corporate Current / Cr Accounts Receivable
    if (inv.status === 'paid' && inv.netReceivable > 0) {
      systemEntries.push({
        id: `sys_inv_pay_${inv.id}`,
        voucherNumber: `AUTO-JV-${String(sysSeq++).padStart(3, '0')}`,
        entryDate: inv.paidDate || inv.issueDate,
        narration: `Client NEFT settlement received for ${inv.invoiceNumber}`,
        debitAccountCode: '1010',
        debitAccountName: getAccountNameByCode('1010'),
        creditAccountCode: '1100',
        creditAccountName: getAccountNameByCode('1100'),
        amount: inv.netReceivable,
        referenceType: 'payment',
        clientId: inv.clientId,
        clientName: inv.clientName,
        status: 'posted',
        isSystemGenerated: true,
        managerId: inv.managerId,
      });
    }
  }

  // 5. Approved / Reimbursed Expenses
  for (const exp of expenses) {
    if (exp.status !== 'approved' && exp.status !== 'reimbursed') continue;
    const expAcc = getExpenseAccountForCategory(exp.category);
    const creditCode =
      exp.status === 'reimbursed'
        ? '1020'
        : exp.reimbursable
          ? '2300'
          : '1020';

    systemEntries.push({
      id: `sys_exp_${exp.id}`,
      voucherNumber: `AUTO-JV-${String(sysSeq++).padStart(3, '0')}`,
      entryDate: exp.expenseDate,
      narration: `${exp.title} (${exp.staffName})`,
      debitAccountCode: expAcc.code,
      debitAccountName: expAcc.name,
      creditAccountCode: creditCode,
      creditAccountName: getAccountNameByCode(creditCode),
      amount: exp.amount,
      referenceType: 'expense',
      clientId: exp.clientId,
      clientName: exp.clientName,
      status: 'posted',
      isSystemGenerated: true,
      managerId: exp.managerId,
    });

    if (exp.gstItcAmount > 0) {
      systemEntries.push({
        id: `sys_exp_itc_${exp.id}`,
        voucherNumber: `AUTO-JV-${String(sysSeq++).padStart(3, '0')}`,
        entryDate: exp.expenseDate,
        narration: `GST Input Tax Credit on ${exp.title}`,
        debitAccountCode: '1220',
        debitAccountName: getAccountNameByCode('1220'),
        creditAccountCode: creditCode,
        creditAccountName: getAccountNameByCode(creditCode),
        amount: exp.gstItcAmount,
        referenceType: 'tax',
        clientId: exp.clientId,
        clientName: exp.clientName,
        status: 'posted',
        isSystemGenerated: true,
        managerId: exp.managerId,
      });
    }
  }

  // 6. Monthly Payroll Accrual (Net Salary + Statutory Deductions)
  const payrollDate = endOfMonthIsoDate(currentMonthKey());
  const totalNetPayroll = payrollRecords.reduce((s, r) => s + r.netSalary, 0);
  const totalStatutoryPayroll = payrollRecords.reduce(
    (s, r) => s + r.statutoryDeductions,
    0
  );
  if (totalNetPayroll > 0) {
    systemEntries.push({
      id: 'sys_payroll_net',
      voucherNumber: `AUTO-JV-${String(sysSeq++).padStart(3, '0')}`,
      entryDate: payrollDate,
      narration: `Monthly net staff salary disbursement (${payrollRecords.length} staff)`,
      debitAccountCode: '5100',
      debitAccountName: getAccountNameByCode('5100'),
      creditAccountCode: '1020',
      creditAccountName: getAccountNameByCode('1020'),
      amount: totalNetPayroll,
      referenceType: 'payroll',
      clientId: clients[0]?.id || 'firm',
      clientName: 'Nexta Firm-Wide',
      status: 'posted',
      isSystemGenerated: true,
      managerId: 'mgr_nexta',
    });
  }
  if (totalStatutoryPayroll > 0) {
    systemEntries.push({
      id: 'sys_payroll_stat',
      voucherNumber: `AUTO-JV-${String(sysSeq++).padStart(3, '0')}`,
      entryDate: payrollDate,
      narration: 'Monthly payroll statutory PF, PT & TDS withholding accrual',
      debitAccountCode: '5100',
      debitAccountName: getAccountNameByCode('5100'),
      creditAccountCode: '2200',
      creditAccountName: getAccountNameByCode('2200'),
      amount: totalStatutoryPayroll,
      referenceType: 'payroll',
      clientId: clients[0]?.id || 'firm',
      clientName: 'Nexta Firm-Wide',
      status: 'posted',
      isSystemGenerated: true,
      managerId: 'mgr_nexta',
    });
  }

  const allEntries = [...manualEntries, ...systemEntries].sort((a, b) =>
    b.entryDate.localeCompare(a.entryDate)
  );

  // Build Trial Balance across Chart of Accounts (ignore reversed entries)
  const debitTotals: Record<string, number> = {};
  const creditTotals: Record<string, number> = {};

  for (const entry of allEntries) {
    if (entry.status === 'reversed') continue;
    debitTotals[entry.debitAccountCode] =
      (debitTotals[entry.debitAccountCode] || 0) + entry.amount;
    creditTotals[entry.creditAccountCode] =
      (creditTotals[entry.creditAccountCode] || 0) + entry.amount;
  }

  const rows: TrialBalanceRow[] = CHART_OF_ACCOUNTS.map((acc) => {
    const openingDebit = acc.normalBalance === 'debit' ? acc.openingBalance : 0;
    const openingCredit =
      acc.normalBalance === 'credit' ? acc.openingBalance : 0;
    const periodDebit = debitTotals[acc.code] || 0;
    const periodCredit = creditTotals[acc.code] || 0;
    const netBalance =
      openingDebit + periodDebit - (openingCredit + periodCredit);
    const closingDebit = netBalance > 0 ? netBalance : 0;
    const closingCredit = netBalance < 0 ? Math.abs(netBalance) : 0;

    return {
      accountCode: acc.code,
      accountName: acc.name,
      accountType: acc.type,
      openingDebit,
      openingCredit,
      periodDebit,
      periodCredit,
      closingDebit,
      closingCredit,
    };
  });

  const totalOpeningDebit = rows.reduce((s, r) => s + r.openingDebit, 0);
  const totalOpeningCredit = rows.reduce((s, r) => s + r.openingCredit, 0);
  const totalPeriodDebit = rows.reduce((s, r) => s + r.periodDebit, 0);
  const totalPeriodCredit = rows.reduce((s, r) => s + r.periodCredit, 0);
  const totalClosingDebit = rows.reduce((s, r) => s + r.closingDebit, 0);
  const totalClosingCredit = rows.reduce((s, r) => s + r.closingCredit, 0);

  return {
    allEntries,
    trialBalance: {
      rows,
      totalOpeningDebit,
      totalOpeningCredit,
      totalPeriodDebit,
      totalPeriodCredit,
      totalClosingDebit,
      totalClosingCredit,
      isBalanced:
        totalClosingDebit === totalClosingCredit &&
        totalPeriodDebit === totalPeriodCredit,
    },
  };
}

/**
 * Computes per-account opening/closing balances and unreconciled transaction counts.
 */
export function calculateBankAccountSummaries(
  transactions: BankTransaction[]
): BankAccountSummary[] {
  const ids: BankAccountId[] = ['bank_hdfc', 'bank_icici', 'cash_petty'];
  return ids.map((accountId) => {
    const meta = BANK_ACCOUNT_META[accountId];
    const txs = transactions.filter((t) => t.accountId === accountId);
    const totalCredits = txs
      .filter((t) => t.txType === 'credit')
      .reduce((s, t) => s + t.amount, 0);
    const totalDebits = txs
      .filter((t) => t.txType === 'debit')
      .reduce((s, t) => s + t.amount, 0);
    const unreconciledCount = txs.filter((t) => !t.reconciled).length;

    return {
      accountId,
      accountName: meta.name,
      accountNumberMasked: meta.masked,
      openingBalance: meta.openingBalance,
      totalCredits,
      totalDebits,
      closingBalance: meta.openingBalance + totalCredits - totalDebits,
      unreconciledCount,
    };
  });
}

/**
 * Builds a weekly actual cashflow + 30-day forward liquidity projection based on
 * current bank balances, open Accounts Receivable, monthly payroll burn, and net GST payable.
 */
export function buildCashflowForecast(
  transactions: BankTransaction[],
  summary: FinanceSummaryMetrics
): CashflowBucket[] {
  const openingCash = Object.values(BANK_ACCOUNT_META).reduce(
    (s, a) => s + a.openingBalance,
    0
  );

  // Build dynamic 3-bucket actuals around the current calendar month + prior month
  const now = new Date();
  const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevMonthKey = currentMonthKey(prevMonthDate);
  const curMonthKey = currentMonthKey(now);
  const prevLabel = prevMonthDate.toLocaleString('en-IN', { month: 'short' });
  const curLabel = now.toLocaleString('en-IN', { month: 'short' });

  const bucketDefs = [
    {
      period: `${prevLabel} W1–W2`,
      start: `${prevMonthKey}-01`,
      end: `${prevMonthKey}-15`,
    },
    {
      period: `${prevLabel} W3–W4`,
      start: `${prevMonthKey}-16`,
      end: endOfMonthIsoDate(prevMonthKey),
    },
    {
      period: `${curLabel} MTD`,
      start: `${curMonthKey}-01`,
      end: endOfMonthIsoDate(curMonthKey),
    },
  ];

  // Include any historical transactions before bucket 1 into the starting balance so totals reconcile
  const priorTransactions = transactions.filter((t) => t.txDate < bucketDefs[0].start);
  const priorNet = priorTransactions.reduce(
    (sum, t) => sum + (t.txType === 'credit' ? t.amount : -t.amount),
    0
  );

  let running = openingCash + priorNet;
  const buckets: CashflowBucket[] = bucketDefs.map((b) => {
    const inRange = transactions.filter(
      (t) => t.txDate >= b.start && t.txDate <= b.end
    );
    const inflows = inRange
      .filter((t) => t.txType === 'credit')
      .reduce((s, t) => s + t.amount, 0);
    const outflows = inRange
      .filter((t) => t.txType === 'debit')
      .reduce((s, t) => s + t.amount, 0);
    const netFlow = inflows - outflows;
    running += netFlow;
    return {
      period: b.period,
      inflows,
      outflows,
      netFlow,
      endingBalance: running,
      isForecast: false,
    };
  });

  // Forecast Bucket 1: Next 15 Days (expected 65% AR collection minus GST cash outflow & pending claims)
  const f1Inflows = Math.round(summary.totalReceivable * 0.65);
  const f1Outflows = summary.netGstPayable + summary.pendingExpenseAmount;
  running += f1Inflows - f1Outflows;
  buckets.push({
    period: 'Next 15d (Est)',
    inflows: f1Inflows,
    outflows: f1Outflows,
    netFlow: f1Inflows - f1Outflows,
    endingBalance: running,
    isForecast: true,
  });

  // Forecast Bucket 2: Days 16–30 (remaining AR + expected retainer billing minus next payroll cycle)
  const f2Inflows =
    Math.round(summary.totalReceivable * 0.35) +
    Math.round(summary.totalRevenueExclGst * 0.55);
  const f2Outflows = summary.totalPayrollCost + summary.totalOperatingExpenses;
  running += f2Inflows - f2Outflows;
  buckets.push({
    period: 'Days 16–30 (Est)',
    inflows: f2Inflows,
    outflows: f2Outflows,
    netFlow: f2Inflows - f2Outflows,
    endingBalance: running,
    isForecast: true,
  });

  return buckets;
}

/**
 * Compares client retainer budgets & budgeted site hours against actual logged hours,
 * actual billed fees, and direct engagement costs to flag Near Limit or Overrun clients.
 */
export function calculateBudgetVariances(
  clients: ClientSite[],
  budgets: ClientBudgetConfig[],
  profitabilityRows: ClientProfitabilityRow[]
): ClientBudgetVarianceRow[] {
  const budgetByClient: Record<string, ClientBudgetConfig> = {};
  for (const b of budgets) {
    budgetByClient[b.clientId] = b;
  }

  return clients.map((client) => {
    const prof = profitabilityRows.find((r) => r.clientId === client.id);
    const cfg = budgetByClient[client.id] || {
      clientId: client.id,
      monthlyFeeTarget: Math.max(80000, prof?.billedRevenue || 100000),
      budgetedHours: Math.max(20, Math.round((prof?.loggedHours || 24) * 1.1)),
    };

    const actualHours = prof?.loggedHours || 0;
    const hoursVariance = Number((cfg.budgetedHours - actualHours).toFixed(1));
    const hoursBurnPct =
      cfg.budgetedHours > 0
        ? Math.round((actualHours / cfg.budgetedHours) * 100)
        : 0;

    const actualBilled = prof?.billedRevenue || 0;
    const feeVariance = actualBilled - cfg.monthlyFeeTarget;
    const directCost =
      (prof?.directLaborCost || 0) + (prof?.directExpenseCost || 0);
    const projectedMarginPct =
      cfg.monthlyFeeTarget > 0
        ? Math.round(
            ((cfg.monthlyFeeTarget - directCost) / cfg.monthlyFeeTarget) * 100
          )
        : 0;

    const status: ClientBudgetVarianceRow['status'] =
      hoursBurnPct > 100
        ? 'Overrun'
        : hoursBurnPct >= 85
          ? 'Near Limit'
          : 'On Budget';

    return {
      clientId: client.id,
      clientName: client.name,
      siteCode: client.siteCode,
      workCategory: client.workCategory,
      budgetedHours: cfg.budgetedHours,
      actualHours,
      hoursVariance,
      hoursBurnPct,
      monthlyFeeTarget: cfg.monthlyFeeTarget,
      actualBilled,
      feeVariance,
      directCost,
      projectedMarginPct,
      status,
    };
  });
}

export function generateTrialBalanceCsv(report: TrialBalanceReport): string {
  const headers = [
    'Account Code',
    'Account Name',
    'Type',
    'Opening Debit (INR)',
    'Opening Credit (INR)',
    'Period Debit (INR)',
    'Period Credit (INR)',
    'Closing Debit (INR)',
    'Closing Credit (INR)',
  ];
  const rows = report.rows.map((r) => [
    r.accountCode,
    r.accountName,
    r.accountType,
    r.openingDebit,
    r.openingCredit,
    r.periodDebit,
    r.periodCredit,
    r.closingDebit,
    r.closingCredit,
  ]);
  rows.push([
    'TOTAL',
    report.isBalanced ? 'Balanced (Dr = Cr)' : 'Unbalanced',
    '',
    report.totalOpeningDebit,
    report.totalOpeningCredit,
    report.totalPeriodDebit,
    report.totalPeriodCredit,
    report.totalClosingDebit,
    report.totalClosingCredit,
  ]);
  return [headers, ...rows]
    .map((r) => r.map(escapeCsvCell).join(','))
    .join('\n');
}

export function generateBankLedgerCsv(transactions: BankTransaction[]): string {
  const headers = [
    'Date',
    'Account',
    'Type',
    'Counterparty',
    'Category',
    'Mode',
    'UTR / Reference',
    'Amount (INR)',
    'Reconciled',
    'Notes',
  ];
  const rows = transactions.map((t) => [
    t.txDate,
    t.accountName,
    t.txType.toUpperCase(),
    t.counterparty,
    t.category,
    t.paymentMode,
    t.referenceNumber,
    t.amount,
    t.reconciled ? 'Yes' : 'Pending',
    t.notes,
  ]);
  return [headers, ...rows]
    .map((r) => r.map(escapeCsvCell).join(','))
    .join('\n');
}

export function generateIncomeStatementCsv(
  statement: DetailedIncomeStatement,
  monthKey: string
): string {
  const headers = ['Line Item', 'Section', `Amount (${monthKey} INR)`, 'Margin / Share (%)'];
  const rows: Array<Array<string | number>> = [];
  for (const s of statement.serviceLineRevenue) {
    rows.push([s.serviceLine, 'Operating Revenue', s.revenueExclGst, s.sharePct]);
  }
  rows.push(['Total Operating Revenue (Excl. GST)', 'Revenue Total', statement.totalRevenue, 100]);
  rows.push(['Direct Field Staff Site Labor', 'Direct Cost', statement.directSiteLabor, '']);
  rows.push(['Direct Client Site Expenses', 'Direct Cost', statement.directClientExpenses, '']);
  rows.push(['Gross Profit', 'Profitability', statement.grossProfit, statement.grossMarginPct]);
  rows.push(['Unallocated Payroll Retainers & Bonuses', 'Indirect Expense', statement.payrollOverhead, '']);
  rows.push(['Firm Audit Software & Office Ops', 'Indirect Expense', statement.firmOperatingExpenses, '']);
  rows.push(['EBITDA / Net Operating Profit', 'Profitability', statement.ebitda, statement.ebitdaMarginPct]);
  rows.push([
    `Estimated Corporate Tax Provision (${statement.estimatedTaxRatePct}%)`,
    'Tax Provision',
    statement.estimatedTaxProvision,
    '',
  ]);
  rows.push(['Estimated Profit After Tax (PAT)', 'Bottom Line', statement.profitAfterTax, statement.patMarginPct]);
  return [headers, ...rows]
    .map((r) => r.map(escapeCsvCell).join(','))
    .join('\n');
}

/**
 * Builds the party-wise and chronological Accounts Receivable (Clients) ledger
 * with running pending balance and overdue tracking.
 */
export function buildReceivablesLedger(
  clients: ClientSite[],
  invoices: ClientInvoice[],
  referenceDate = todayIsoDate()
): {
  entries: ReceivableLedgerEntry[];
  parties: ReceivablePartySummary[];
  totals: {
    totalBilledInclGst: number;
    totalTdsDeducted: number;
    totalNetReceivable: number;
    totalCollected: number;
    totalOutstanding: number;
    totalOverdue: number;
  };
} {
  const posted = invoices
    .filter((i) => i.status !== 'draft')
    .slice()
    .sort((a, b) => a.issueDate.localeCompare(b.issueDate));

  let runningBalance = 0;
  const partyMap = new Map<string, ReceivablePartySummary>();

  for (const c of clients) {
    partyMap.set(c.id, {
      clientId: c.id,
      clientName: c.name,
      invoiceCount: 0,
      totalBilledInclGst: 0,
      totalTdsDeducted: 0,
      totalCollected: 0,
      outstandingBalance: 0,
      overdueBalance: 0,
    });
  }

  const entries: ReceivableLedgerEntry[] = posted.map((inv) => {
    const receivedAmount = inv.status === 'paid' ? inv.netReceivable : 0;
    const balanceDue = Math.max(0, inv.netReceivable - receivedAmount);
    const daysPastDue = calculateDaysPastDue(inv.dueDate, inv.status, referenceDate);
    runningBalance += balanceDue;

    const existing = partyMap.get(inv.clientId) || {
      clientId: inv.clientId,
      clientName: inv.clientName,
      invoiceCount: 0,
      totalBilledInclGst: 0,
      totalTdsDeducted: 0,
      totalCollected: 0,
      outstandingBalance: 0,
      overdueBalance: 0,
    };
    existing.invoiceCount += 1;
    existing.totalBilledInclGst += inv.totalAmount;
    existing.totalTdsDeducted += inv.tdsAmount;
    existing.totalCollected += receivedAmount;
    existing.outstandingBalance += balanceDue;
    if (inv.status === 'overdue' || (inv.status === 'sent' && daysPastDue > 0)) {
      existing.overdueBalance += balanceDue;
    }
    partyMap.set(inv.clientId, existing);

    return {
      id: `ar_${inv.id}`,
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      clientId: inv.clientId,
      clientName: inv.clientName,
      workScope: inv.workScope,
      issueDate: inv.issueDate,
      dueDate: inv.dueDate,
      grossAmount: inv.totalAmount,
      tdsAmount: inv.tdsAmount,
      netReceivable: inv.netReceivable,
      receivedAmount,
      balanceDue,
      runningBalance,
      status: inv.status,
      daysPastDue,
    };
  });

  const parties = Array.from(partyMap.values())
    .filter((p) => p.invoiceCount > 0)
    .sort((a, b) => b.outstandingBalance - a.outstandingBalance || b.totalBilledInclGst - a.totalBilledInclGst);

  const totals = entries.reduce(
    (acc, e) => ({
      totalBilledInclGst: acc.totalBilledInclGst + e.grossAmount,
      totalTdsDeducted: acc.totalTdsDeducted + e.tdsAmount,
      totalNetReceivable: acc.totalNetReceivable + e.netReceivable,
      totalCollected: acc.totalCollected + e.receivedAmount,
      totalOutstanding: acc.totalOutstanding + e.balanceDue,
      totalOverdue:
        acc.totalOverdue +
        (e.status === 'overdue' || (e.status === 'sent' && e.daysPastDue > 0)
          ? e.balanceDue
          : 0),
    }),
    {
      totalBilledInclGst: 0,
      totalTdsDeducted: 0,
      totalNetReceivable: 0,
      totalCollected: 0,
      totalOutstanding: 0,
      totalOverdue: 0,
    }
  );

  return { entries: entries.reverse(), parties, totals };
}

/**
 * Builds the unified Accounts Payable ledger combining staff/vendor expenses,
 * monthly payroll net payable, statutory payroll withholdings, and net GST payable.
 */
export function buildPayablesLedger(
  expenses: FinanceExpense[],
  payrollRecords: StaffPayrollRecord[],
  summary: FinanceSummaryMetrics,
  monthKey = currentMonthKey()
): {
  entries: PayableLedgerEntry[];
  parties: PayablePartySummary[];
  totals: {
    totalPayable: number;
    totalPaid: number;
    totalOutstanding: number;
    pendingExpenseCount: number;
  };
} {
  const raw: Omit<PayableLedgerEntry, 'runningBalance'>[] = [];

  for (const exp of expenses) {
    if (exp.status === 'rejected') continue;
    const isPaid = exp.status === 'reimbursed';
    const paidAmount = isPaid ? exp.amount : 0;
    raw.push({
      id: `ap_exp_${exp.id}`,
      sourceType: 'expense',
      sourceId: exp.id,
      refNumber: `EXP-${exp.id.slice(-5).toUpperCase()}`,
      partyName: exp.staffName || 'Vendor / Staff',
      category: exp.category,
      entryDate: exp.expenseDate,
      description: `${exp.title}${exp.clientName ? ` · ${exp.clientName}` : ''}`,
      amount: exp.amount,
      paidAmount,
      balanceDue: Math.max(0, exp.amount - paidAmount),
      status: isPaid ? 'paid' : exp.status === 'approved' ? 'approved' : 'pending',
      canMarkPaid: !isPaid,
    });
  }

  const endOfMonth = endOfMonthIsoDate(monthKey);
  const totalNetPayroll = payrollRecords.reduce((s, r) => s + r.netSalary, 0);
  if (totalNetPayroll > 0) {
    raw.push({
      id: `ap_payroll_net_${monthKey}`,
      sourceType: 'payroll_net',
      sourceId: monthKey,
      refNumber: `PAY-${monthKey}`,
      partyName: `Staff Payroll (${payrollRecords.length} staff)`,
      category: 'Salaries Payable',
      entryDate: endOfMonth,
      description: `Monthly net staff salaries for ${monthKey}`,
      amount: totalNetPayroll,
      paidAmount: 0,
      balanceDue: totalNetPayroll,
      status: 'pending',
      canMarkPaid: false,
    });
  }

  const totalStatPayroll = payrollRecords.reduce(
    (s, r) => s + r.statutoryDeductions,
    0
  );
  if (totalStatPayroll > 0) {
    raw.push({
      id: `ap_payroll_stat_${monthKey}`,
      sourceType: 'payroll_statutory',
      sourceId: monthKey,
      refNumber: `STAT-${monthKey}`,
      partyName: 'PF / PT / Payroll TDS Dept.',
      category: 'Statutory Payable',
      entryDate: endOfMonth,
      description: `Payroll statutory withholdings for ${monthKey}`,
      amount: totalStatPayroll,
      paidAmount: 0,
      balanceDue: totalStatPayroll,
      status: 'pending',
      canMarkPaid: false,
    });
  }

  if (summary.netGstPayable > 0) {
    raw.push({
      id: `ap_gst_${monthKey}`,
      sourceType: 'gst',
      sourceId: monthKey,
      refNumber: `GST-${monthKey}`,
      partyName: 'GST Dept. (GSTR-3B)',
      category: 'Tax Payable',
      entryDate: endOfMonth,
      description: `Net output GST payable after ITC (${monthKey})`,
      amount: summary.netGstPayable,
      paidAmount: 0,
      balanceDue: summary.netGstPayable,
      status: 'pending',
      canMarkPaid: false,
    });
  }

  raw.sort((a, b) => a.entryDate.localeCompare(b.entryDate));
  let runningBalance = 0;
  const partyMap = new Map<string, PayablePartySummary>();

  const entries: PayableLedgerEntry[] = raw.map((item) => {
    runningBalance += item.balanceDue;
    const key = `${item.partyName}__${item.category}`;
    const existing = partyMap.get(key) || {
      partyId: key,
      partyName: item.partyName,
      category: item.category,
      itemCount: 0,
      totalPayable: 0,
      totalPaid: 0,
      outstandingBalance: 0,
    };
    existing.itemCount += 1;
    existing.totalPayable += item.amount;
    existing.totalPaid += item.paidAmount;
    existing.outstandingBalance += item.balanceDue;
    partyMap.set(key, existing);

    return { ...item, runningBalance };
  });

  const parties = Array.from(partyMap.values()).sort(
    (a, b) => b.outstandingBalance - a.outstandingBalance || b.totalPayable - a.totalPayable
  );

  const totals = entries.reduce(
    (acc, e) => ({
      totalPayable: acc.totalPayable + e.amount,
      totalPaid: acc.totalPaid + e.paidAmount,
      totalOutstanding: acc.totalOutstanding + e.balanceDue,
      pendingExpenseCount:
        acc.pendingExpenseCount + (e.sourceType === 'expense' && e.balanceDue > 0 ? 1 : 0),
    }),
    { totalPayable: 0, totalPaid: 0, totalOutstanding: 0, pendingExpenseCount: 0 }
  );

  return { entries: entries.reverse(), parties, totals };
}

export function generateReceivablesCsv(entries: ReceivableLedgerEntry[]): string {
  const headers = [
    'Bill Number',
    'Issue Date',
    'Due Date',
    'Client Name',
    'Services',
    'Gross Bill (INR)',
    'TDS Deducted (INR)',
    'Net Receivable (INR)',
    'Received (INR)',
    'Balance Due (INR)',
    'Status',
    'Days Past Due',
  ];
  const rows = entries.map((e) => [
    e.invoiceNumber,
    e.issueDate,
    e.dueDate,
    e.clientName,
    e.workScope,
    e.grossAmount,
    e.tdsAmount,
    e.netReceivable,
    e.receivedAmount,
    e.balanceDue,
    e.status,
    e.daysPastDue,
  ]);
  return [headers, ...rows]
    .map((r) => r.map(escapeCsvCell).join(','))
    .join('\n');
}

export function generatePayablesCsv(entries: PayableLedgerEntry[]): string {
  const headers = [
    'Ref Number',
    'Date',
    'Party / Payee',
    'Category',
    'Description',
    'Amount (INR)',
    'Paid (INR)',
    'Balance Due (INR)',
    'Status',
  ];
  const rows = entries.map((e) => [
    e.refNumber,
    e.entryDate,
    e.partyName,
    e.category,
    e.description,
    e.amount,
    e.paidAmount,
    e.balanceDue,
    e.status,
  ]);
  return [headers, ...rows]
    .map((r) => r.map(escapeCsvCell).join(','))
    .join('\n');
}
