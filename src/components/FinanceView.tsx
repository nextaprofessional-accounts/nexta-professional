import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Building2,
  Download,
  FileSpreadsheet,
  Palette,
  Plus,
  Receipt,
  Target,
  WalletCards,
} from 'lucide-react';
import {
  BankTransaction,
  ClientBudgetConfig,
  ClientInvoice,
  ClientSite,
  ComplianceConfig,
  DutyLog,
  ExpenseStatus,
  FinanceExpense,
  InvoiceStatus,
  InvoiceTemplate,
  JournalEntry,
  PayrollPolicy,
  StaffMember,
  StaffPayrollRecord,
} from '../types';
import {
  EditBankTxInput,
  EditExpenseInput,
  EditInvoiceInput,
  EditJournalEntryInput,
  NewBankTxInput,
  NewExpenseInput,
  NewInvoiceInput,
  NewJournalEntryInput,
} from '../hooks/useNextaWorkspace';
import { formatCurrencyINR } from '../utils/calculations';
import {
  DateRangeFilter,
  DEFAULT_DATE_RANGE_FILTER,
  isDateInRange,
  matchesSearch,
} from '../utils/filters';
import { getActiveDefaultTdsOption } from '../utils/compliance';
import {
  buildCashflowForecast,
  buildDetailedIncomeStatement,
  buildGeneralLedgerAndTrialBalance,
  buildPayablesLedger,
  buildReceivablesLedger,
  calculateBankAccountSummaries,
  calculateBudgetVariances,
  calculateClientProfitability,
  calculateFinanceSummary,
  generateBankLedgerCsv,
  generateIncomeStatementCsv,
  generateInvoicesCsv,
  generatePayablesCsv,
  generateProfitabilityCsv,
  generateReceivablesCsv,
  generateTrialBalanceCsv,
  summarizeArAging,
} from '../utils/finance';
import { exportClientInvoicePdf } from '../utils/pdfExport';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { CreateInvoiceModal } from './CreateInvoiceModal';
import {
  EditBankTxModal,
  EditExpenseModal,
  EditInvoiceModal,
  EditJournalEntryModal,
} from './EditEntryModals';
import { ModuleFilterBar } from './ModuleFilterBar';
import { InvoiceDetailModal } from './finance/InvoiceDetailModal';
import { FinancePnlTab } from './finance/FinancePnlTab';
import { FinanceInvoicesTab } from './finance/FinanceInvoicesTab';
import { FinancePartyLedgersTab } from './finance/FinancePartyLedgersTab';
import { FinanceLedgerTab } from './finance/FinanceLedgerTab';
import { FinanceBankingTab } from './finance/FinanceBankingTab';
import { FinanceBudgetsTaxTab } from './finance/FinanceBudgetsTaxTab';
import { FinanceExpensesTab } from './finance/FinanceExpensesTab';
import { FinanceInvoiceTemplateTab } from './finance/FinanceInvoiceTemplateTab';

type FinanceTab =
  | 'pnl'
  | 'invoices'
  | 'party_ledgers'
  | 'template'
  | 'ledger'
  | 'banking'
  | 'budgets'
  | 'expenses';

type PendingDelete =
  | { type: 'invoice'; item: ClientInvoice }
  | { type: 'expense'; item: FinanceExpense }
  | { type: 'journal'; item: JournalEntry }
  | { type: 'bankTx'; item: BankTransaction };

interface FinanceViewProps {
  clients: ClientSite[];
  staff: StaffMember[];
  dutyLogs: DutyLog[];
  payrollRecords: StaffPayrollRecord[];
  policy: PayrollPolicy;
  invoices: ClientInvoice[];
  expenses: FinanceExpense[];
  journalEntries: JournalEntry[];
  bankTransactions: BankTransaction[];
  clientBudgets: ClientBudgetConfig[];
  invoiceTemplate: InvoiceTemplate;
  complianceConfig: ComplianceConfig;
  onSaveComplianceConfig: (next: Partial<ComplianceConfig>) => Promise<void>;
  onResetComplianceConfig: () => Promise<void>;
  onSaveInvoiceTemplate: (draft: Partial<InvoiceTemplate>) => Promise<void>;
  onResetInvoiceTemplate: () => Promise<void>;
  onCreateInvoice: (input: NewInvoiceInput) => Promise<void>;
  onEditInvoice: (invoiceId: string, input: EditInvoiceInput) => Promise<void>;
  onDeleteInvoice: (invoiceId: string) => Promise<void>;
  onUpdateInvoiceStatus: (
    invoiceId: string,
    status: InvoiceStatus
  ) => Promise<void>;
  onAddExpense: (input: NewExpenseInput) => Promise<void>;
  onEditExpense: (expenseId: string, input: EditExpenseInput) => Promise<void>;
  onDeleteExpense: (expenseId: string) => Promise<void>;
  onUpdateExpenseStatus: (
    expenseId: string,
    status: ExpenseStatus
  ) => Promise<void>;
  onPostJournalEntry: (input: NewJournalEntryInput) => Promise<void>;
  onEditJournalEntry: (
    entryId: string,
    input: EditJournalEntryInput
  ) => Promise<void>;
  onDeleteJournalEntry: (entryId: string) => Promise<void>;
  onReverseJournalEntry: (entryId: string) => Promise<void>;
  onRecordBankTransaction: (input: NewBankTxInput) => Promise<void>;
  onEditBankTransaction: (
    txId: string,
    input: EditBankTxInput
  ) => Promise<void>;
  onDeleteBankTransaction: (txId: string) => Promise<void>;
  onReconcileBankTransaction: (txId: string) => Promise<void>;
  onUpdateClientBudget: (
    clientId: string,
    monthlyFeeTarget: number,
    budgetedHours: number
  ) => void;
}

export function FinanceView({
  clients,
  staff,
  dutyLogs,
  payrollRecords,
  policy,
  invoices,
  expenses,
  journalEntries,
  bankTransactions,
  clientBudgets,
  invoiceTemplate,
  complianceConfig,
  onSaveComplianceConfig,
  onResetComplianceConfig,
  onSaveInvoiceTemplate,
  onResetInvoiceTemplate,
  onCreateInvoice,
  onEditInvoice,
  onDeleteInvoice,
  onUpdateInvoiceStatus,
  onAddExpense,
  onEditExpense,
  onDeleteExpense,
  onUpdateExpenseStatus,
  onPostJournalEntry,
  onEditJournalEntry,
  onDeleteJournalEntry,
  onReverseJournalEntry,
  onRecordBankTransaction,
  onEditBankTransaction,
  onDeleteBankTransaction,
  onReconcileBankTransaction,
  onUpdateClientBudget,
}: FinanceViewProps) {
  const [activeTab, setActiveTab] = useState<FinanceTab>('pnl');
  const [filter, setFilter] = useState<DateRangeFilter>(
    DEFAULT_DATE_RANGE_FILTER
  );
  const [clientFilter, setClientFilter] = useState<string>('all');
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(
    null
  );
  const [exportNotice, setExportNotice] = useState('');

  // Edit & Delete Modal States for Posted Financial Entries
  const [editingInvoice, setEditingInvoice] = useState<ClientInvoice | null>(
    null
  );
  const [editingExpense, setEditingExpense] = useState<FinanceExpense | null>(
    null
  );
  const [editingJournal, setEditingJournal] = useState<JournalEntry | null>(
    null
  );
  const [editingBankTx, setEditingBankTx] = useState<BankTransaction | null>(
    null
  );
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(
    null
  );

  // Global Date-Range, Client & Search Filtering across all Finance Records
  const filteredInvoices = useMemo(
    () =>
      invoices.filter((inv) => {
        if (clientFilter !== 'all' && inv.clientId !== clientFilter) return false;
        if (!isDateInRange(inv.issueDate, filter.fromDate, filter.toDate)) {
          return false;
        }
        return matchesSearch(filter.search, [
          inv.invoiceNumber,
          inv.clientName,
          inv.workScope,
          inv.status,
          inv.issueDate,
          inv.dueDate,
        ]);
      }),
    [invoices, clientFilter, filter]
  );

  const filteredExpenses = useMemo(
    () =>
      expenses.filter((exp) => {
        if (clientFilter !== 'all' && exp.clientId !== clientFilter) return false;
        if (!isDateInRange(exp.expenseDate, filter.fromDate, filter.toDate)) {
          return false;
        }
        return matchesSearch(filter.search, [
          exp.title,
          exp.category,
          exp.staffName,
          exp.clientName,
          exp.notes,
          exp.status,
          exp.expenseDate,
        ]);
      }),
    [expenses, clientFilter, filter]
  );

  const filteredJournals = useMemo(
    () =>
      journalEntries.filter((jv) => {
        if (clientFilter !== 'all' && jv.clientId !== clientFilter) return false;
        if (!isDateInRange(jv.entryDate, filter.fromDate, filter.toDate)) {
          return false;
        }
        return matchesSearch(filter.search, [
          jv.voucherNumber,
          jv.narration,
          jv.debitAccountName,
          jv.creditAccountName,
          jv.clientName,
          jv.entryDate,
        ]);
      }),
    [journalEntries, clientFilter, filter]
  );

  const filteredBankTransactions = useMemo(
    () =>
      bankTransactions.filter((tx) => {
        if (!isDateInRange(tx.txDate, filter.fromDate, filter.toDate)) {
          return false;
        }
        return matchesSearch(filter.search, [
          tx.counterparty,
          tx.category,
          tx.accountName,
          tx.referenceNumber,
          tx.paymentMode,
          tx.notes,
          tx.txDate,
        ]);
      }),
    [bankTransactions, filter]
  );

  const filteredDutyLogs = useMemo(
    () =>
      dutyLogs.filter((l) => {
        if (clientFilter !== 'all' && l.clientId !== clientFilter) return false;
        return isDateInRange(l.workDate, filter.fromDate, filter.toDate);
      }),
    [dutyLogs, clientFilter, filter.fromDate, filter.toDate]
  );

  const activeClients = useMemo(
    () =>
      clientFilter === 'all'
        ? clients
        : clients.filter((c) => c.id === clientFilter),
    [clients, clientFilter]
  );

  const summary = useMemo(
    () =>
      calculateFinanceSummary(
        filteredInvoices,
        filteredExpenses,
        payrollRecords
      ),
    [filteredInvoices, filteredExpenses, payrollRecords]
  );

  const clientProfitability = useMemo(
    () =>
      calculateClientProfitability(
        activeClients,
        filteredInvoices,
        filteredDutyLogs,
        staff,
        filteredExpenses
      ),
    [
      activeClients,
      filteredInvoices,
      filteredDutyLogs,
      staff,
      filteredExpenses,
    ]
  );

  const incomeStatement = useMemo(
    () =>
      buildDetailedIncomeStatement(
        activeClients,
        filteredInvoices,
        filteredDutyLogs,
        staff,
        filteredExpenses,
        payrollRecords,
        complianceConfig.incomeTaxRatePct
      ),
    [
      activeClients,
      filteredInvoices,
      filteredDutyLogs,
      staff,
      filteredExpenses,
      payrollRecords,
      complianceConfig.incomeTaxRatePct,
    ]
  );

  const defaultTdsSection = useMemo(
    () => getActiveDefaultTdsOption(complianceConfig).section,
    [complianceConfig]
  );

  const { allEntries, trialBalance } = useMemo(
    () =>
      buildGeneralLedgerAndTrialBalance(
        clients,
        filteredInvoices,
        filteredExpenses,
        payrollRecords,
        filteredJournals,
        defaultTdsSection
      ),
    [
      clients,
      filteredInvoices,
      filteredExpenses,
      payrollRecords,
      filteredJournals,
      defaultTdsSection,
    ]
  );

  const receivablesLedger = useMemo(
    () => buildReceivablesLedger(activeClients, filteredInvoices),
    [activeClients, filteredInvoices]
  );

  const payablesLedger = useMemo(
    () =>
      buildPayablesLedger(
        filteredExpenses,
        payrollRecords,
        summary,
        policy.monthKey
      ),
    [filteredExpenses, payrollRecords, summary, policy.monthKey]
  );

  const bankSummaries = useMemo(
    () => calculateBankAccountSummaries(filteredBankTransactions),
    [filteredBankTransactions]
  );

  const cashflowForecast = useMemo(
    () => buildCashflowForecast(filteredBankTransactions, summary),
    [filteredBankTransactions, summary]
  );

  const budgetVariances = useMemo(
    () =>
      calculateBudgetVariances(
        activeClients,
        clientBudgets,
        clientProfitability
      ),
    [activeClients, clientBudgets, clientProfitability]
  );

  const arAging = useMemo(
    () => summarizeArAging(filteredInvoices),
    [filteredInvoices]
  );

  const selectedInvoice = useMemo(
    () => invoices.find((i) => i.id === selectedInvoiceId) || null,
    [invoices, selectedInvoiceId]
  );

  const selectedInvoiceClient = useMemo(
    () =>
      selectedInvoice
        ? clients.find((c) => c.id === selectedInvoice.clientId)
        : undefined,
    [clients, selectedInvoice]
  );

  const triggerDownload = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setExportNotice(`Exported ${filename}`);
  };

  const totalFilteredEntries =
    filteredInvoices.length +
    filteredExpenses.length +
    filteredJournals.length +
    filteredBankTransactions.length;
  const totalAllEntries =
    invoices.length +
    expenses.length +
    journalEntries.length +
    bankTransactions.length;

  const tabs: Array<{
    id: FinanceTab;
    label: string;
    icon: typeof FileSpreadsheet;
  }> = [
    { id: 'pnl', label: 'P&L', icon: FileSpreadsheet },
    {
      id: 'invoices',
      label: `Billing (${filteredInvoices.length})`,
      icon: Receipt,
    },
    {
      id: 'party_ledgers',
      label: 'AR / AP Ledgers',
      icon: ArrowLeftRight,
    },
    { id: 'template', label: 'Templates', icon: Palette },
    { id: 'ledger', label: 'Ledger', icon: BookOpen },
    { id: 'banking', label: 'Bank & Cash', icon: Building2 },
    { id: 'budgets', label: 'Tax & Setup', icon: Target },
    {
      id: 'expenses',
      label: `Expenses (${filteredExpenses.length})`,
      icon: WalletCards,
    },
  ];

  const deleteDialogMeta = useMemo(() => {
    if (!pendingDelete) return null;
    if (pendingDelete.type === 'invoice') {
      return {
        title: 'Delete Posted Invoice',
        entryLabel: `${pendingDelete.item.invoiceNumber} · ${pendingDelete.item.clientName} (${formatCurrencyINR(pendingDelete.item.totalAmount)})`,
        impactNote:
          'Deleting this invoice removes it from Accounts Receivable, GST Output Tax, TDS Receivables, and Revenue books immediately.',
      };
    }
    if (pendingDelete.type === 'expense') {
      return {
        title: 'Delete Posted Expense',
        entryLabel: `${pendingDelete.item.title} · ${pendingDelete.item.clientName} (${formatCurrencyINR(pendingDelete.item.amount)})`,
        impactNote:
          'Removing this expense entry recalculates Operating Outflow, GST Input Tax Credit (ITC), and client engagement margins immediately.',
      };
    }
    if (pendingDelete.type === 'journal') {
      return {
        title: 'Delete Journal Voucher',
        entryLabel: `${pendingDelete.item.voucherNumber} · ${pendingDelete.item.narration} (${formatCurrencyINR(pendingDelete.item.amount)})`,
        impactNote:
          'Deleting this manual voucher removes both its Debit and Credit legs from the General Ledger and Trial Balance. For audit trails, you can also use Reverse instead.',
      };
    }
    return {
      title: 'Delete Bank Entry',
      entryLabel: `${pendingDelete.item.referenceNumber} · ${pendingDelete.item.counterparty} (${formatCurrencyINR(pendingDelete.item.amount)})`,
      impactNote:
        'Removing this bank transaction updates the account closing balance and 30-day cashflow projection immediately.',
    };
  }, [pendingDelete]);

  return (
    <div className="space-y-7">
      {/* Executive Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Billing, Accounts &amp; Tax
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Simple billing, Nexta letterhead invoices, receivables &amp; payables ledgers, and configurable tax rules for {policy.monthKey}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {exportNotice && (
            <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium mr-1">
              {exportNotice}
            </span>
          )}
          <button
            type="button"
            onClick={() =>
              triggerDownload(
                `nexta-client-profitability-${policy.monthKey}.csv`,
                generateProfitabilityCsv(clientProfitability)
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Profitability CSV
          </button>
          <button
            type="button"
            onClick={() => setInvoiceModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-xl hover:bg-blue-700 transition-colors whitespace-nowrap shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Create Invoice
          </button>
        </div>
      </div>

      {/* Global Finance Search & Date Range Filter Bar */}
      <ModuleFilterBar
        value={filter}
        onChange={setFilter}
        searchPlaceholder="Search invoices, expenses, vouchers, bank UTRs, counterparties, or clients..."
        dateLabel="Posting Date"
        resultCount={totalFilteredEntries}
        totalCount={totalAllEntries}
        resultLabel="posted entries"
        hasExtraActive={clientFilter !== 'all'}
        onResetExtra={() => setClientFilter('all')}
        testIdPrefix="finance"
        extraControls={
          <select
            aria-label="Filter finance books by client"
            value={clientFilter}
            onChange={(e) => setClientFilter(e.target.value)}
            className="h-9 px-3 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900"
          >
            <option value="all">All Client Engagements</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        }
      />

      {/* Executive P&L & Cashflow KPI Strip */}
      <section aria-label="Financial summary">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_3px_rgba(15,23,42,0.03)] rounded-2xl divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800/80">
          <div className="p-6">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {complianceConfig.gstEnabled
                ? 'Billed Revenue (Excl. GST)'
                : 'Billed Revenue'}
            </p>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-[26px] font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                {formatCurrencyINR(summary.totalRevenueExclGst)}
              </span>
            </div>
            {complianceConfig.gstEnabled ? (
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                Gross incl. GST: {formatCurrencyINR(summary.totalBilledInclGst)}
              </p>
            ) : (
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                GST turned off in Tax &amp; Compliance
              </p>
            )}
          </div>

          <div className="p-6">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {complianceConfig.tdsEnabled
                ? 'Collected Cash (Net of TDS)'
                : 'Collected Cash'}
            </p>
            <div className="mt-2 flex items-baseline gap-2">
              <span
                data-testid="finance-collected-cash"
                className="text-[26px] font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums"
              >
                {formatCurrencyINR(summary.totalCollected)}
              </span>
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                {summary.collectionRatePct}%
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Open AR: {formatCurrencyINR(summary.totalReceivable)}
            </p>
          </div>

          <div className="p-6">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Operating Outflow (Payroll + Ops)
            </p>
            <div className="mt-2 flex items-baseline gap-2">
              <span
                data-testid="finance-operating-outflow"
                className="text-[26px] font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums"
              >
                {formatCurrencyINR(summary.totalOperatingOutflow)}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Payroll {formatCurrencyINR(summary.totalPayrollCost)} · Ops{' '}
              {formatCurrencyINR(summary.totalOperatingExpenses)}
            </p>
          </div>

          <div className="p-6">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Net Operating Profit (EBITDA)
            </p>
            <div className="mt-2 flex items-baseline gap-2">
              <span
                data-testid="finance-net-profit"
                className={`text-[26px] font-semibold font-mono tabular-nums ${
                  summary.netOperatingProfit >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-700 dark:text-red-400'
                }`}
              >
                {formatCurrencyINR(summary.netOperatingProfit)}
              </span>
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                {summary.netMarginPct}% margin
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Est. PAT: {formatCurrencyINR(incomeStatement.profitAfterTax)}
            </p>
          </div>
        </div>
      </section>

      {/* Sub-Navigation Tabs */}
      <div className="flex items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Finance module sections"
          className="inline-flex flex-wrap items-center gap-1 p-1.5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_3px_rgba(15,23,42,0.03)] rounded-2xl max-w-full"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-xl transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-slate-900 dark:bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/70'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: P&L & INCOME STATEMENT */}
      {activeTab === 'pnl' && (
        <FinancePnlTab
          monthKey={policy.monthKey}
          summary={summary}
          incomeStatement={incomeStatement}
          clientProfitability={clientProfitability}
          payrollRecords={payrollRecords}
          complianceConfig={complianceConfig}
          onExportIncomeStatementCsv={() =>
            triggerDownload(
              `nexta-income-statement-${policy.monthKey}.csv`,
              generateIncomeStatementCsv(incomeStatement, policy.monthKey)
            )
          }
          onNavigateTab={(tab) => setActiveTab(tab)}
        />
      )}

      {/* TAB 2: INVOICES & AR AGING */}
      {activeTab === 'invoices' && (
        <FinanceInvoicesTab
          invoices={filteredInvoices}
          arAging={arAging}
          complianceConfig={complianceConfig}
          onUpdateInvoiceStatus={onUpdateInvoiceStatus}
          onSelectInvoice={(inv) => setSelectedInvoiceId(inv.id)}
          onDownloadInvoicePdf={(inv) => {
            const client = clients.find((c) => c.id === inv.clientId);
            const filename = exportClientInvoicePdf(
              inv,
              client,
              invoiceTemplate,
              complianceConfig
            );
            setExportNotice(`Downloaded ${filename}`);
            setTimeout(() => setExportNotice(''), 3500);
          }}
          onEditInvoice={(inv) => setEditingInvoice(inv)}
          onDeleteInvoice={(inv) =>
            setPendingDelete({ type: 'invoice', item: inv })
          }
          onCustomizeTemplate={() => setActiveTab('template')}
        />
      )}

      {/* TAB 2B: RECEIVABLES & PAYABLES LEDGERS */}
      {activeTab === 'party_ledgers' && (
        <FinancePartyLedgersTab
          receivables={receivablesLedger}
          payables={payablesLedger}
          onUpdateInvoiceStatus={onUpdateInvoiceStatus}
          onUpdateExpenseStatus={onUpdateExpenseStatus}
          onExportReceivablesCsv={() =>
            triggerDownload(
              `nexta-receivables-ledger-${policy.monthKey}.csv`,
              generateReceivablesCsv(receivablesLedger.entries)
            )
          }
          onExportPayablesCsv={() =>
            triggerDownload(
              `nexta-payables-ledger-${policy.monthKey}.csv`,
              generatePayablesCsv(payablesLedger.entries)
            )
          }
        />
      )}

      {/* TAB 2C: INVOICE TEMPLATE DESIGNER */}
      {activeTab === 'template' && (
        <FinanceInvoiceTemplateTab
          template={invoiceTemplate}
          complianceConfig={complianceConfig}
          invoices={invoices}
          clients={clients}
          monthKey={policy.monthKey}
          onSaveTemplate={onSaveInvoiceTemplate}
          onResetTemplate={onResetInvoiceTemplate}
        />
      )}

      {/* TAB 3: DOUBLE-ENTRY GENERAL LEDGER & TRIAL BALANCE */}
      {activeTab === 'ledger' && (
        <FinanceLedgerTab
          clients={clients}
          allEntries={allEntries}
          trialBalance={trialBalance}
          onPostJournalEntry={onPostJournalEntry}
          onReverseJournalEntry={onReverseJournalEntry}
          onEditJournalEntry={(entry) => setEditingJournal(entry)}
          onDeleteJournalEntry={(entry) =>
            setPendingDelete({ type: 'journal', item: entry })
          }
          onExportTrialBalanceCsv={() =>
            triggerDownload(
              `nexta-trial-balance-${policy.monthKey}.csv`,
              generateTrialBalanceCsv(trialBalance)
            )
          }
        />
      )}

      {/* TAB 4: BANK ACCOUNTS, RECONCILIATION & 30-DAY CASHFLOW FORECAST */}
      {activeTab === 'banking' && (
        <FinanceBankingTab
          bankTransactions={filteredBankTransactions}
          bankSummaries={bankSummaries}
          cashflowForecast={cashflowForecast}
          onRecordBankTransaction={onRecordBankTransaction}
          onReconcileBankTransaction={onReconcileBankTransaction}
          onEditBankTransaction={(tx) => setEditingBankTx(tx)}
          onDeleteBankTransaction={(tx) =>
            setPendingDelete({ type: 'bankTx', item: tx })
          }
          onExportBankLedgerCsv={() =>
            triggerDownload(
              `nexta-bank-ledger-${policy.monthKey}.csv`,
              generateBankLedgerCsv(filteredBankTransactions)
            )
          }
        />
      )}

      {/* TAB 5: TAX, COMPLIANCE & CLIENT BUDGETS */}
      {activeTab === 'budgets' && (
        <FinanceBudgetsTaxTab
          monthKey={policy.monthKey}
          budgetVariances={budgetVariances}
          invoices={filteredInvoices}
          summary={summary}
          complianceConfig={complianceConfig}
          onSaveComplianceConfig={onSaveComplianceConfig}
          onResetComplianceConfig={onResetComplianceConfig}
          onUpdateClientBudget={onUpdateClientBudget}
          onExportGstr1Csv={() =>
            triggerDownload(
              `nexta-gstr1-tds-register-${policy.monthKey}.csv`,
              generateInvoicesCsv(filteredInvoices)
            )
          }
        />
      )}

      {/* TAB 6: EXPENSES & STAFF REIMBURSEMENTS */}
      {activeTab === 'expenses' && (
        <FinanceExpensesTab
          expenses={filteredExpenses}
          staff={staff}
          clients={clients}
          onAddExpense={onAddExpense}
          onUpdateExpenseStatus={onUpdateExpenseStatus}
          onEditExpense={(exp) => setEditingExpense(exp)}
          onDeleteExpense={(exp) =>
            setPendingDelete({ type: 'expense', item: exp })
          }
        />
      )}

      {/* Create & Preview Modals */}
      <CreateInvoiceModal
        isOpen={invoiceModalOpen}
        onClose={() => setInvoiceModalOpen(false)}
        clients={clients}
        complianceConfig={complianceConfig}
        defaultBillingMonth={policy.monthKey}
        onSubmit={onCreateInvoice}
      />

      <InvoiceDetailModal
        invoice={selectedInvoice}
        client={selectedInvoiceClient}
        template={invoiceTemplate}
        complianceConfig={complianceConfig}
        onClose={() => setSelectedInvoiceId(null)}
        onUpdateStatus={onUpdateInvoiceStatus}
        onCustomizeTemplate={() => {
          setSelectedInvoiceId(null);
          setActiveTab('template');
        }}
      />

      {/* Posted Entry Edit Modals */}
      <EditInvoiceModal
        invoice={editingInvoice}
        clients={clients}
        complianceConfig={complianceConfig}
        onClose={() => setEditingInvoice(null)}
        onSave={onEditInvoice}
      />

      <EditExpenseModal
        expense={editingExpense}
        staff={staff}
        clients={clients}
        onClose={() => setEditingExpense(null)}
        onSave={onEditExpense}
      />

      <EditJournalEntryModal
        entry={editingJournal}
        clients={clients}
        onClose={() => setEditingJournal(null)}
        onSave={onEditJournalEntry}
      />

      <EditBankTxModal
        tx={editingBankTx}
        onClose={() => setEditingBankTx(null)}
        onSave={onEditBankTransaction}
      />

      {/* Unified Posted Entry Delete Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={Boolean(pendingDelete && deleteDialogMeta)}
        title={deleteDialogMeta?.title || 'Delete Entry'}
        entryLabel={deleteDialogMeta?.entryLabel || ''}
        impactNote={deleteDialogMeta?.impactNote || ''}
        onCancel={() => setPendingDelete(null)}
        onConfirm={async () => {
          if (!pendingDelete) return;
          if (pendingDelete.type === 'invoice') {
            await onDeleteInvoice(pendingDelete.item.id);
          } else if (pendingDelete.type === 'expense') {
            await onDeleteExpense(pendingDelete.item.id);
          } else if (pendingDelete.type === 'journal') {
            await onDeleteJournalEntry(pendingDelete.item.id);
          } else if (pendingDelete.type === 'bankTx') {
            await onDeleteBankTransaction(pendingDelete.item.id);
          }
        }}
      />
    </div>
  );
}
