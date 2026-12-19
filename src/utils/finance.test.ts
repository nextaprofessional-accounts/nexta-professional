import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCashflowForecast,
  buildDetailedIncomeStatement,
  buildGeneralLedgerAndTrialBalance,
  buildPayablesLedger,
  buildReceivablesLedger,
  calculateBankAccountSummaries,
  calculateBudgetVariances,
  calculateClientProfitability,
  calculateDaysPastDue,
  calculateFinanceSummary,
  calculateInvoiceTotals,
  generateBankLedgerCsv,
  generateIncomeStatementCsv,
  generateInvoicesCsv,
  generatePayablesCsv,
  generateProfitabilityCsv,
  generateReceivablesCsv,
  generateTrialBalanceCsv,
  summarizeArAging,
} from './finance';
import {
  BankTransaction,
  ClientBudgetConfig,
  ClientInvoice,
  ClientSite,
  DutyLog,
  FinanceExpense,
  JournalEntry,
  StaffMember,
  StaffPayrollRecord,
} from '../types';

const mockClients: ClientSite[] = [
  {
    id: 'client_1',
    name: 'Meridian Textiles Ltd',
    siteCode: 'NXP-BKC-01',
    workCategory: 'Statutory Audit',
    city: 'Mumbai',
    address: 'BKC Tower 4',
    lat: 19.0652,
    lng: 72.8685,
    geofenceRadiusMeters: 350,
    managerId: 'mgr_1',
  },
];

const mockStaff: StaffMember[] = [
  {
    id: 'staff_1',
    ownerId: 'uid_1',
    name: 'Priya Nair',
    designation: 'Senior Audit Manager',
    department: 'Audit',
    avatarUrl: '',
    baseSalary: 56000,
    hourlyRate: 500,
    status: 'on-site',
    currentSiteId: 'client_1',
    currentLat: 19.0652,
    currentLng: 72.8685,
    lastCheckInAt: '09:00',
  },
];

const mockLogs: DutyLog[] = [
  {
    id: 'log_1',
    staffId: 'staff_1',
    staffUid: 'uid_1',
    staffName: 'Priya Nair',
    clientId: 'client_1',
    clientName: 'Meridian Textiles Ltd',
    workDate: '2026-11-20',
    checkInTime: '09:00',
    checkOutTime: '19:00',
    hoursWorked: 10,
    lat: 19.0652,
    lng: 72.8685,
    geofenceVerified: true,
    distanceMeters: 20,
    notes: 'Audit field shift',
    managerId: 'mgr_1',
  },
];

const mockInvoices: ClientInvoice[] = [
  {
    id: 'inv_1',
    invoiceNumber: 'NXP-2026-101',
    clientId: 'client_1',
    clientName: 'Meridian Textiles Ltd',
    billingMonth: '2026-11',
    workScope: 'Q3 Statutory Audit',
    billableHours: 10,
    subtotal: 100000,
    gstRatePct: 18,
    gstAmount: 18000,
    tdsRatePct: 10,
    tdsAmount: 10000,
    totalAmount: 118000,
    netReceivable: 108000,
    status: 'paid',
    issueDate: '2026-11-01',
    dueDate: '2026-11-15',
    paidDate: '2026-11-14',
    managerId: 'mgr_1',
  },
  {
    id: 'inv_2',
    invoiceNumber: 'NXP-2026-102',
    clientId: 'client_1',
    clientName: 'Meridian Textiles Ltd',
    billingMonth: '2026-11',
    workScope: 'GST Advisory Retainer',
    billableHours: 5,
    subtotal: 50000,
    gstRatePct: 18,
    gstAmount: 9000,
    tdsRatePct: 10,
    tdsAmount: 5000,
    totalAmount: 59000,
    netReceivable: 54000,
    status: 'overdue',
    issueDate: '2026-10-20',
    dueDate: '2026-11-05',
    paidDate: '',
    managerId: 'mgr_1',
  },
];

const mockExpenses: FinanceExpense[] = [
  {
    id: 'exp_1',
    title: 'Client Site Travel & Cab',
    category: 'Site Travel',
    staffId: 'staff_1',
    staffName: 'Priya Nair',
    clientId: 'client_1',
    clientName: 'Meridian Textiles Ltd',
    expenseDate: '2026-11-20',
    amount: 4000,
    gstItcAmount: 720,
    reimbursable: true,
    status: 'approved',
    notes: 'BKC round trips',
    managerId: 'mgr_1',
  },
  {
    id: 'exp_2',
    title: 'Pending Courier Claim',
    category: 'Statutory & Filing',
    staffId: 'staff_1',
    staffName: 'Priya Nair',
    clientId: 'client_1',
    clientName: 'Meridian Textiles Ltd',
    expenseDate: '2026-11-22',
    amount: 1500,
    gstItcAmount: 0,
    reimbursable: true,
    status: 'pending',
    notes: 'Filing docs',
    managerId: 'mgr_1',
  },
];

test('calculateInvoiceTotals accurately computes 18% GST, 10% TDS, gross total, and net receivable', () => {
  const res = calculateInvoiceTotals(100000, 18, 10);
  assert.equal(res.subtotal, 100000);
  assert.equal(res.gstAmount, 18000);
  assert.equal(res.totalAmount, 118000);
  assert.equal(res.tdsAmount, 10000);
  assert.equal(res.netReceivable, 108000);
});

test('calculateDaysPastDue and summarizeArAging bucket overdue invoices accurately', () => {
  assert.equal(calculateDaysPastDue('2026-11-05', 'overdue', '2026-12-08'), 33);
  assert.equal(calculateDaysPastDue('2026-11-05', 'paid', '2026-12-08'), 0);

  const aging = summarizeArAging(mockInvoices, '2026-12-08');
  assert.equal(aging.current, 0);
  assert.equal(aging.days1To30, 0);
  assert.equal(aging.days31To60, 54000);
  assert.equal(aging.totalOutstanding, 54000);
});

test('calculateClientProfitability reconciles revenue against direct site labor and approved expenses', () => {
  const [row] = calculateClientProfitability(
    mockClients,
    mockInvoices,
    mockLogs,
    mockStaff,
    mockExpenses
  );
  assert.equal(row.billedRevenue, 150000);
  assert.equal(row.directLaborCost, 5000); // 10h * 500
  assert.equal(row.directExpenseCost, 4000); // excludes pending exp_2
  assert.equal(row.grossProfit, 141000);
  assert.equal(row.marginPct, 94);
  assert.equal(row.effectiveHourlyYield, 15000);
});

test('calculateFinanceSummary computes firm P&L, net GST payable, TDS receivable, and pending claims', () => {
  const fakePayroll = [
    { grossSalary: 80000, netSalary: 73600 },
  ] as StaffPayrollRecord[];

  const summary = calculateFinanceSummary(mockInvoices, mockExpenses, fakePayroll);
  assert.equal(summary.totalRevenueExclGst, 150000);
  assert.equal(summary.totalCollected, 108000);
  assert.equal(summary.totalReceivable, 54000);
  assert.equal(summary.totalPayrollCost, 80000);
  assert.equal(summary.totalOperatingExpenses, 4000);
  assert.equal(summary.totalOperatingOutflow, 84000);
  assert.equal(summary.netOperatingProfit, 66000);
  assert.equal(summary.netMarginPct, 44);
  assert.equal(summary.outputGstTotal, 27000);
  assert.equal(summary.inputGstCredit, 720);
  assert.equal(summary.netGstPayable, 26280);
  assert.equal(summary.tdsReceivableTotal, 15000);
  assert.equal(summary.pendingExpenseCount, 1);
  assert.equal(summary.pendingExpenseAmount, 1500);
});

test('Finance CSV generators produce clean headers and formatted rows', () => {
  const invCsv = generateInvoicesCsv(mockInvoices);
  assert.ok(invCsv.includes('Invoice Number,Client Name'));
  assert.ok(invCsv.includes('NXP-2026-101'));

  const profRows = calculateClientProfitability(
    mockClients,
    mockInvoices,
    mockLogs,
    mockStaff,
    mockExpenses
  );
  const profCsv = generateProfitabilityCsv(profRows);
  assert.ok(profCsv.includes('Site Code,Client Name'));
  assert.ok(profCsv.includes('141000'));
});

test('buildDetailedIncomeStatement computes service-line revenue, gross profit, EBITDA, tax provision, and PAT', () => {
  const fakePayroll = [
    { grossSalary: 80000, netSalary: 73600, statutoryDeductions: 6400 },
  ] as StaffPayrollRecord[];

  const stmt = buildDetailedIncomeStatement(
    mockClients,
    mockInvoices,
    mockLogs,
    mockStaff,
    mockExpenses,
    fakePayroll,
    25
  );

  assert.equal(stmt.totalRevenue, 150000);
  assert.equal(stmt.serviceLineRevenue.length, 1);
  assert.equal(stmt.serviceLineRevenue[0].serviceLine, 'Statutory Audit');
  assert.equal(stmt.directSiteLabor, 5000);
  assert.equal(stmt.directClientExpenses, 4000);
  assert.equal(stmt.grossProfit, 141000);
  assert.equal(stmt.payrollOverhead, 75000); // 80000 gross - 5000 direct site labor
  assert.equal(stmt.ebitda, 66000);
  assert.equal(stmt.estimatedTaxProvision, 16500);
  assert.equal(stmt.profitAfterTax, 49500);

  const csv = generateIncomeStatementCsv(stmt, '2026-11');
  assert.ok(csv.includes('EBITDA / Net Operating Profit'));
  assert.ok(csv.includes('49500'));
});

test('buildGeneralLedgerAndTrialBalance always keeps Total Debits equal to Total Credits', () => {
  const fakePayroll = [
    { grossSalary: 80000, netSalary: 73600, statutoryDeductions: 6400 },
  ] as StaffPayrollRecord[];

  const manualEntries: JournalEntry[] = [
    {
      id: 'jv_1',
      voucherNumber: 'JV-2627-001',
      entryDate: '2026-11-25',
      narration: 'Office rent adjustment',
      debitAccountCode: '5400',
      debitAccountName: 'Statutory Filing & Office Ops',
      creditAccountCode: '1020',
      creditAccountName: 'ICICI Operating & Payroll A/c',
      amount: 15000,
      referenceType: 'manual',
      clientId: 'client_1',
      clientName: 'Meridian Textiles Ltd',
      status: 'posted',
      managerId: 'mgr_1',
    },
    {
      id: 'jv_2',
      voucherNumber: 'JV-2627-002',
      entryDate: '2026-11-26',
      narration: 'Reversed duplicate entry',
      debitAccountCode: '5200',
      debitAccountName: 'Audit Software & Cloud Tools',
      creditAccountCode: '1020',
      creditAccountName: 'ICICI Operating & Payroll A/c',
      amount: 9999,
      referenceType: 'manual',
      clientId: 'client_1',
      clientName: 'Meridian Textiles Ltd',
      status: 'reversed',
      managerId: 'mgr_1',
    },
  ];

  const { allEntries, trialBalance } = buildGeneralLedgerAndTrialBalance(
    mockClients,
    mockInvoices,
    mockExpenses,
    fakePayroll,
    manualEntries
  );

  assert.ok(allEntries.length > 5);
  assert.equal(trialBalance.isBalanced, true);
  assert.equal(trialBalance.totalOpeningDebit, trialBalance.totalOpeningCredit);
  assert.equal(trialBalance.totalPeriodDebit, trialBalance.totalPeriodCredit);
  assert.equal(trialBalance.totalClosingDebit, trialBalance.totalClosingCredit);

  // Reversed entry should not affect 5200 period debits
  const row5200 = trialBalance.rows.find((r) => r.accountCode === '5200');
  assert.equal(row5200?.periodDebit, 0);

  const tbCsv = generateTrialBalanceCsv(trialBalance);
  assert.ok(tbCsv.includes('Balanced (Dr = Cr)'));
});

test('calculateBankAccountSummaries, buildCashflowForecast, and calculateBudgetVariances compute accurately', () => {
  const txs: BankTransaction[] = [
    {
      id: 'tx_1',
      accountId: 'bank_hdfc',
      accountName: 'HDFC Corporate Current A/c',
      txDate: '2026-11-14',
      txType: 'credit',
      amount: 108000,
      counterparty: 'Meridian Textiles Ltd',
      category: 'Client Invoice Settlement',
      paymentMode: 'NEFT',
      referenceNumber: 'UTR2611148821',
      reconciled: true,
      notes: 'Inv 101',
      managerId: 'mgr_1',
    },
    {
      id: 'tx_2',
      accountId: 'bank_icici',
      accountName: 'ICICI Operating & Payroll A/c',
      txDate: '2026-11-20',
      txType: 'debit',
      amount: 25000,
      counterparty: 'Software Vendor',
      category: 'Audit Software',
      paymentMode: 'NEFT',
      referenceNumber: 'UTR2611209912',
      reconciled: false,
      notes: 'Annual license',
      managerId: 'mgr_1',
    },
  ];

  const summaries = calculateBankAccountSummaries(txs);
  const hdfc = summaries.find((s) => s.accountId === 'bank_hdfc');
  const icici = summaries.find((s) => s.accountId === 'bank_icici');
  assert.equal(hdfc?.closingBalance, 108000);
  assert.equal(hdfc?.unreconciledCount, 0);
  assert.equal(icici?.closingBalance, -25000);
  assert.equal(icici?.unreconciledCount, 1);

  const fakePayroll = [{ grossSalary: 80000, netSalary: 73600 }] as StaffPayrollRecord[];
  const financeSummary = calculateFinanceSummary(mockInvoices, mockExpenses, fakePayroll);
  const forecast = buildCashflowForecast(txs, financeSummary);
  assert.equal(forecast.length, 5);
  assert.equal(forecast[3].isForecast, true);
  assert.equal(forecast[4].isForecast, true);

  const bankCsv = generateBankLedgerCsv(txs);
  assert.ok(bankCsv.includes('UTR2611148821'));

  const profRows = calculateClientProfitability(
    mockClients,
    mockInvoices,
    mockLogs,
    mockStaff,
    mockExpenses
  );
  const budgets: ClientBudgetConfig[] = [
    { clientId: 'client_1', monthlyFeeTarget: 140000, budgetedHours: 8 },
  ];
  const [variance] = calculateBudgetVariances(mockClients, budgets, profRows);
  assert.equal(variance.actualHours, 10);
  assert.equal(variance.hoursBurnPct, 125);
  assert.equal(variance.status, 'Overrun');
  assert.equal(variance.feeVariance, 10000);
});

test('buildReceivablesLedger and buildPayablesLedger compute party balances, running totals, and CSVs', () => {
  const ar = buildReceivablesLedger(mockClients, mockInvoices, '2026-12-08');
  assert.equal(ar.entries.length, 2);
  assert.equal(ar.parties.length, 1);
  assert.equal(ar.totals.totalCollected, 108000);
  assert.equal(ar.totals.totalOutstanding, 54000);
  assert.equal(ar.totals.totalOverdue, 54000);
  assert.equal(ar.parties[0].totalTdsDeducted, 15000);
  const arCsv = generateReceivablesCsv(ar.entries);
  assert.ok(arCsv.includes('Bill Number,Issue Date'));
  assert.ok(arCsv.includes('NXP-2026-102'));

  const fakePayroll = [
    { grossSalary: 80000, netSalary: 73600, statutoryDeductions: 6400 },
  ] as StaffPayrollRecord[];
  const summary = calculateFinanceSummary(mockInvoices, mockExpenses, fakePayroll);
  const ap = buildPayablesLedger(mockExpenses, fakePayroll, summary, '2026-11');
  assert.equal(ap.totals.pendingExpenseCount, 2);
  assert.equal(ap.totals.totalOutstanding, 4000 + 1500 + 73600 + 6400 + 26280);
  assert.ok(ap.parties.some((p) => p.category === 'Tax Payable'));
  assert.ok(ap.parties.some((p) => p.category === 'Salaries Payable'));
  const apCsv = generatePayablesCsv(ap.entries);
  assert.ok(apCsv.includes('Ref Number,Date'));
  assert.ok(apCsv.includes('GST Dept.'));
});
