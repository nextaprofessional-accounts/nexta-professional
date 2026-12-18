export type WorkType =
  | 'GST & Tax Filing'
  | 'Statutory Audit'
  | 'Bookkeeping & Ledger'
  | 'Payroll Reconciliation'
  | 'MIS & Advisory';

export type TaskStatus = 'todo' | 'in_progress' | 'review' | 'completed';
export type TaskPriority = 'high' | 'medium' | 'low';
export type StaffPresenceStatus = 'on-site' | 'in-transit' | 'remote' | 'off-duty';
export type NotificationCategory =
  | 'gps_checkin'
  | 'task_update'
  | 'reallocation'
  | 'payroll'
  | 'finance';
export type NavSection =
  | 'overview'
  | 'tasks'
  | 'gps'
  | 'payroll'
  | 'finance'
  | 'reports'
  | 'setup';

export type InvoiceStatus = 'draft' | 'sent' | 'paid' | 'overdue';
export type ExpenseCategory =
  | 'Site Travel'
  | 'Audit Software'
  | 'Statutory & Filing'
  | 'Client Reimbursement'
  | 'Office Ops';
export type ExpenseStatus = 'pending' | 'approved' | 'reimbursed' | 'rejected';

export interface StaffMember {
  id: string;
  ownerId: string;
  name: string;
  designation: string;
  department: string;
  avatarUrl: string;
  baseSalary: number;
  hourlyRate: number;
  status: StaffPresenceStatus;
  currentSiteId: string;
  currentLat: number;
  currentLng: number;
  lastCheckInAt: string;
}

export interface ClientSite {
  id: string;
  name: string;
  siteCode: string;
  workCategory: WorkType;
  city: string;
  address: string;
  lat: number;
  lng: number;
  geofenceRadiusMeters: number;
  managerId: string;
}

export interface AccountingTask {
  id: string;
  title: string;
  clientId: string;
  clientName: string;
  workType: WorkType;
  assigneeId: string;
  assigneeUid: string;
  assigneeName: string;
  status: TaskStatus;
  progress: number;
  priority: TaskPriority;
  estimatedHours: number;
  loggedHours: number;
  qualityScore: number;
  dueDate: string;
  managerId: string;
}

export interface DutyLog {
  id: string;
  staffId: string;
  staffUid: string;
  staffName: string;
  clientId: string;
  clientName: string;
  workDate: string;
  checkInTime: string;
  checkOutTime: string;
  hoursWorked: number;
  lat: number;
  lng: number;
  geofenceVerified: boolean;
  distanceMeters: number;
  notes: string;
  managerId: string;
}

export interface DashboardNotification {
  id: string;
  recipientUid: string;
  title: string;
  message: string;
  category: NotificationCategory;
  isRead: boolean;
  relatedSite: string;
  timestampLabel: string;
}

export interface PayrollPolicy {
  id: string;
  monthKey: string;
  overtimeThresholdHours: number;
  overtimeMultiplier: number;
  multiSiteAllowancePerSite: number;
  bonusTierHighPct: number;
  bonusTierMidPct: number;
  managerId: string;
}

export interface ClientInvoice {
  id: string;
  invoiceNumber: string;
  clientId: string;
  clientName: string;
  billingMonth: string;
  workScope: string;
  billableHours: number;
  subtotal: number;
  gstRatePct: number;
  gstAmount: number;
  tdsRatePct: number;
  tdsAmount: number;
  totalAmount: number;
  netReceivable: number;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string;
  paidDate: string;
  managerId: string;
}

export type InvoiceTemplateLayout = 'classic' | 'modern' | 'minimal';
export type InvoiceLogoSize = 'sm' | 'md' | 'lg';

export interface InvoiceTemplate {
  id: string;
  managerId: string;
  layout: InvoiceTemplateLayout;
  accentColor: string;
  logoDataUrl: string;
  logoSize: InvoiceLogoSize;
  companyName: string;
  tagline: string;
  address: string;
  cityStatePin: string;
  phone: string;
  email: string;
  website: string;
  gstin: string;
  pan: string;
  stateCode: string;
  placeOfSupply: string;
  invoiceTitle: string;
  invoicePrefix: string;
  sacCode: string;
  bankBeneficiary: string;
  bankName: string;
  bankAccountNumber: string;
  bankIfsc: string;
  upiId: string;
  paymentTerms: string;
  footerNote: string;
  signatoryName: string;
  signatoryTitle: string;
  showLogo: boolean;
  showGstinPan: boolean;
  showBankDetails: boolean;
  showHoursColumn: boolean;
  showTdsBreakdown: boolean;
  showSignatory: boolean;
}

export interface FinanceExpense {
  id: string;
  title: string;
  category: ExpenseCategory;
  staffId: string;
  staffName: string;
  clientId: string;
  clientName: string;
  expenseDate: string;
  amount: number;
  gstItcAmount: number;
  reimbursable: boolean;
  status: ExpenseStatus;
  notes: string;
  managerId: string;
}

export interface ClientProfitabilityRow {
  clientId: string;
  clientName: string;
  siteCode: string;
  workCategory: WorkType;
  loggedHours: number;
  billedRevenue: number;
  collectedCash: number;
  directLaborCost: number;
  directExpenseCost: number;
  grossProfit: number;
  marginPct: number;
  effectiveHourlyYield: number;
}

export interface FinanceSummaryMetrics {
  totalRevenueExclGst: number;
  totalBilledInclGst: number;
  totalCollected: number;
  totalReceivable: number;
  overdueReceivable: number;
  collectionRatePct: number;
  totalPayrollCost: number;
  totalOperatingExpenses: number;
  totalOperatingOutflow: number;
  pendingExpenseCount: number;
  pendingExpenseAmount: number;
  netOperatingProfit: number;
  netMarginPct: number;
  outputGstTotal: number;
  inputGstCredit: number;
  netGstPayable: number;
  tdsReceivableTotal: number;
}

export type AccountType = 'Asset' | 'Liability' | 'Equity' | 'Revenue' | 'Expense';

export interface ChartOfAccount {
  code: string;
  name: string;
  type: AccountType;
  normalBalance: 'debit' | 'credit';
  openingBalance: number;
}

export type JournalReferenceType =
  | 'manual'
  | 'invoice'
  | 'payment'
  | 'expense'
  | 'payroll'
  | 'tax';

export type JournalStatus = 'posted' | 'reversed';

export interface JournalEntry {
  id: string;
  voucherNumber: string;
  entryDate: string;
  narration: string;
  debitAccountCode: string;
  debitAccountName: string;
  creditAccountCode: string;
  creditAccountName: string;
  amount: number;
  referenceType: JournalReferenceType;
  clientId: string;
  clientName: string;
  status: JournalStatus;
  isSystemGenerated?: boolean;
  managerId: string;
}

export interface TrialBalanceRow {
  accountCode: string;
  accountName: string;
  accountType: AccountType;
  openingDebit: number;
  openingCredit: number;
  periodDebit: number;
  periodCredit: number;
  closingDebit: number;
  closingCredit: number;
}

export interface TrialBalanceReport {
  rows: TrialBalanceRow[];
  totalOpeningDebit: number;
  totalOpeningCredit: number;
  totalPeriodDebit: number;
  totalPeriodCredit: number;
  totalClosingDebit: number;
  totalClosingCredit: number;
  isBalanced: boolean;
}

export type BankAccountId = 'bank_hdfc' | 'bank_icici' | 'cash_petty';
export type BankTxType = 'credit' | 'debit';
export type PaymentMode = 'NEFT' | 'RTGS' | 'UPI' | 'Challan' | 'Cash';

export interface BankTransaction {
  id: string;
  accountId: BankAccountId;
  accountName: string;
  txDate: string;
  txType: BankTxType;
  amount: number;
  counterparty: string;
  category: string;
  paymentMode: PaymentMode;
  referenceNumber: string;
  reconciled: boolean;
  notes: string;
  managerId: string;
}

export interface BankAccountSummary {
  accountId: BankAccountId;
  accountName: string;
  accountNumberMasked: string;
  openingBalance: number;
  totalCredits: number;
  totalDebits: number;
  closingBalance: number;
  unreconciledCount: number;
}

export interface CashflowBucket {
  period: string;
  inflows: number;
  outflows: number;
  netFlow: number;
  endingBalance: number;
  isForecast: boolean;
}

export interface ServiceLineRevenueRow {
  serviceLine: WorkType;
  invoiceCount: number;
  revenueExclGst: number;
  gstAmount: number;
  sharePct: number;
}

export interface DetailedIncomeStatement {
  serviceLineRevenue: ServiceLineRevenueRow[];
  totalRevenue: number;
  directSiteLabor: number;
  directClientExpenses: number;
  totalDirectCost: number;
  grossProfit: number;
  grossMarginPct: number;
  payrollOverhead: number;
  firmOperatingExpenses: number;
  totalIndirectExpenses: number;
  ebitda: number;
  ebitdaMarginPct: number;
  estimatedTaxRatePct: number;
  estimatedTaxProvision: number;
  profitAfterTax: number;
  patMarginPct: number;
}

export interface ClientBudgetConfig {
  id?: string;
  clientId: string;
  monthlyFeeTarget: number;
  budgetedHours: number;
  managerId?: string;
}

export interface ClientBudgetVarianceRow {
  clientId: string;
  clientName: string;
  siteCode: string;
  workCategory: WorkType;
  budgetedHours: number;
  actualHours: number;
  hoursVariance: number;
  hoursBurnPct: number;
  monthlyFeeTarget: number;
  actualBilled: number;
  feeVariance: number;
  directCost: number;
  projectedMarginPct: number;
  status: 'On Budget' | 'Near Limit' | 'Overrun';
}

export interface PerformanceMetrics {
  staffId: string;
  totalTasks: number;
  completedTasks: number;
  completionRatePct: number;
  avgQualityScore: number;
  utilizationRatePct: number;
  performanceIndex: number;
  tier: 'High Performer' | 'Meets Target' | 'Developing';
  bonusPct: number;
}

export interface StaffPayrollRecord {
  staff: StaffMember;
  totalSiteHours: number;
  regularHours: number;
  overtimeHours: number;
  distinctSitesVisited: number;
  multiSiteDays: number;
  siteShiftsCount: number;
  baseSalary: number;
  regularSitePay: number;
  overtimePay: number;
  multiSiteAllowance: number;
  performanceBonus: number;
  grossSalary: number;
  statutoryDeductions: number;
  netSalary: number;
  performance: PerformanceMetrics;
  shiftLogs: DutyLog[];
  completedTasksList: AccountingTask[];
}

export interface ClientProductivitySummary {
  clientId: string;
  clientName: string;
  siteCode: string;
  totalHours: number;
  visitCount: number;
  totalTasks: number;
  completedTasks: number;
  completionRatePct: number;
  assignedStaffCount: number;
}
