import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Save, X } from 'lucide-react';
import {
  AccountingTask,
  BankAccountId,
  BankTransaction,
  BankTxType,
  ClientInvoice,
  ClientSite,
  ComplianceConfig,
  DutyLog,
  ExpenseCategory,
  ExpenseStatus,
  FinanceExpense,
  InvoiceStatus,
  JournalEntry,
  PaymentMode,
  StaffMember,
  TaskPriority,
  TaskStatus,
  WorkType,
} from '../types';
import {
  EditBankTxInput,
  EditDutyLogInput,
  EditExpenseInput,
  EditInvoiceInput,
  EditJournalEntryInput,
  EditTaskInput,
} from '../hooks/useNextaWorkspace';
import { formatCurrencyINR } from '../utils/calculations';
import {
  BANK_ACCOUNT_META,
  calculateInvoiceTotals,
  CHART_OF_ACCOUNTS,
} from '../utils/finance';

const WORK_TYPES: WorkType[] = [
  'GST & Tax Filing',
  'Statutory Audit',
  'Bookkeeping & Ledger',
  'Payroll Reconciliation',
  'MIS & Advisory',
];

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Site Travel',
  'Audit Software',
  'Statutory & Filing',
  'Client Reimbursement',
  'Office Ops',
];

const PAYMENT_MODES: PaymentMode[] = ['NEFT', 'RTGS', 'UPI', 'Challan', 'Cash'];

const INPUT_CLASS =
  'w-full h-10 px-3 text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:border-blue-500 transition-colors';

const LABEL_CLASS = 'block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5';

function ModalShell({
  title,
  subtitle,
  onClose,
  onSubmit,
  submitting,
  submitLabel = 'Save Changes',
  children,
}: {
  title: string;
  subtitle: string;
  onClose: () => void;
  onSubmit: (e: FormEvent) => void;
  submitting: boolean;
  submitLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[1px] overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden my-6">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-800/55">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={onSubmit}>
          <div className="p-6 space-y-4 max-h-[72vh] overflow-y-auto">
            {children}
          </div>
          <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-800/55 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              data-testid="edit-modal-save"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {submitting ? 'Saving...' : submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* =========================== 1. EDIT TASK MODAL =========================== */
export function EditTaskModal({
  task,
  clients,
  staff,
  onClose,
  onSave,
}: {
  task: AccountingTask | null;
  clients: ClientSite[];
  staff: StaffMember[];
  onClose: () => void;
  onSave: (taskId: string, input: EditTaskInput) => Promise<void>;
}) {
  const [title, setTitle] = useState('');
  const [clientId, setClientId] = useState('');
  const [workType, setWorkType] = useState<WorkType>('Statutory Audit');
  const [assigneeId, setAssigneeId] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [progress, setProgress] = useState(0);
  const [estimatedHours, setEstimatedHours] = useState(4);
  const [loggedHours, setLoggedHours] = useState(0);
  const [qualityScore, setQualityScore] = useState(90);
  const [dueDate, setDueDate] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!task) return;
    setTitle(task.title);
    setClientId(task.clientId);
    setWorkType(task.workType);
    setAssigneeId(task.assigneeId);
    setPriority(task.priority);
    setStatus(task.status);
    setProgress(task.progress);
    setEstimatedHours(task.estimatedHours);
    setLoggedHours(task.loggedHours);
    setQualityScore(task.qualityScore);
    setDueDate(task.dueDate);
  }, [task]);

  if (!task) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSubmitting(true);
    try {
      await onSave(task.id, {
        title,
        clientId,
        workType,
        assigneeId,
        priority,
        status,
        progress,
        estimatedHours,
        loggedHours,
        qualityScore,
        dueDate,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title="Edit Accounting Duty"
      subtitle={`Revising task ${task.id} · Updates KPIs & staff performance index`}
      onClose={onClose}
      onSubmit={handleSubmit}
      submitting={submitting}
    >
      <div>
        <label className={LABEL_CLASS}>Deliverable Title</label>
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          data-testid="edit-task-title"
          className={INPUT_CLASS}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className={LABEL_CLASS}>Client Engagement</label>
          <select
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            className={INPUT_CLASS}
          >
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={LABEL_CLASS}>Service Line</label>
          <select
            value={workType}
            onChange={(e) => setWorkType(e.target.value as WorkType)}
            className={INPUT_CLASS}
          >
            {WORK_TYPES.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className={LABEL_CLASS}>Assignee</label>
          <select
            value={assigneeId}
            onChange={(e) => setAssigneeId(e.target.value)}
            className={INPUT_CLASS}
          >
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={LABEL_CLASS}>Status</label>
          <select
            value={status}
            onChange={(e) => {
              const next = e.target.value as TaskStatus;
              setStatus(next);
              if (next === 'completed') setProgress(100);
            }}
            className={INPUT_CLASS}
          >
            <option value="todo">To-Do</option>
            <option value="in_progress">In Progress</option>
            <option value="review">Partner Review</option>
            <option value="completed">Completed</option>
          </select>
        </div>
        <div>
          <label className={LABEL_CLASS}>Priority</label>
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
            className={INPUT_CLASS}
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-12 gap-3.5">
        <div className="col-span-2 sm:col-span-5">
          <label className={LABEL_CLASS}>Due Date</label>
          <input
            type="date"
            required
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>
        <div className="sm:col-span-2">
          <label className={LABEL_CLASS}>Progress %</label>
          <input
            type="number"
            min={0}
            max={100}
            value={progress}
            onChange={(e) => setProgress(Number(e.target.value))}
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>
        <div className="sm:col-span-2">
          <label className={LABEL_CLASS}>Est. Hrs</label>
          <input
            type="number"
            step={0.5}
            min={0.5}
            value={estimatedHours}
            onChange={(e) => setEstimatedHours(Number(e.target.value))}
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>
        <div className="sm:col-span-3">
          <label className={LABEL_CLASS}>Logged Hrs</label>
          <input
            type="number"
            step={0.5}
            min={0}
            value={loggedHours}
            onChange={(e) => setLoggedHours(Number(e.target.value))}
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>
      </div>

      <div>
        <label className={LABEL_CLASS}>
          Quality Audit Score ({qualityScore}/100)
        </label>
        <input
          type="range"
          min={50}
          max={100}
          value={qualityScore}
          onChange={(e) => setQualityScore(Number(e.target.value))}
          className="w-full accent-blue-600"
        />
      </div>
    </ModalShell>
  );
}

/* =========================== 2. EDIT DUTY LOG MODAL =========================== */
export function EditDutyLogModal({
  log,
  clients,
  onClose,
  onSave,
}: {
  log: DutyLog | null;
  clients: ClientSite[];
  onClose: () => void;
  onSave: (logId: string, input: EditDutyLogInput) => Promise<void>;
}) {
  const [clientId, setClientId] = useState('');
  const [workDate, setWorkDate] = useState('');
  const [checkInTime, setCheckInTime] = useState('');
  const [checkOutTime, setCheckOutTime] = useState('');
  const [hoursWorked, setHoursWorked] = useState(4);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!log) return;
    setClientId(log.clientId);
    setWorkDate(log.workDate);
    setCheckInTime(log.checkInTime);
    setCheckOutTime(log.checkOutTime);
    setHoursWorked(log.hoursWorked);
    setNotes(log.notes);
  }, [log]);

  if (!log) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onSave(log.id, {
        clientId,
        workDate,
        checkInTime,
        checkOutTime,
        hoursWorked,
        notes,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title="Edit GPS Duty Shift"
      subtitle={`${log.staffName} · Correcting site hours automatically recalculates monthly payroll`}
      onClose={onClose}
      onSubmit={handleSubmit}
      submitting={submitting}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className={LABEL_CLASS}>Client Site</label>
          <select
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            className={INPUT_CLASS}
          >
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.siteCode})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={LABEL_CLASS}>Work Date</label>
          <input
            type="date"
            required
            value={workDate}
            onChange={(e) => setWorkDate(e.target.value)}
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div>
          <label className={LABEL_CLASS}>Check-In</label>
          <input
            type="time"
            required
            value={checkInTime}
            onChange={(e) => setCheckInTime(e.target.value)}
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>
        <div>
          <label className={LABEL_CLASS}>Check-Out</label>
          <input
            type="time"
            required
            value={checkOutTime}
            onChange={(e) => setCheckOutTime(e.target.value)}
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>
        <div>
          <label className={LABEL_CLASS}>Hours Worked</label>
          <input
            type="number"
            step={0.25}
            min={0.25}
            max={24}
            required
            value={hoursWorked}
            onChange={(e) => setHoursWorked(Number(e.target.value))}
            data-testid="edit-duty-hours"
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>
      </div>

      <div>
        <label className={LABEL_CLASS}>Shift Work Notes</label>
        <textarea
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl focus:border-blue-500"
        />
      </div>
    </ModalShell>
  );
}

/* =========================== 3. EDIT INVOICE MODAL =========================== */
export function EditInvoiceModal({
  invoice,
  clients,
  complianceConfig,
  onClose,
  onSave,
}: {
  invoice: ClientInvoice | null;
  clients: ClientSite[];
  complianceConfig?: ComplianceConfig;
  onClose: () => void;
  onSave: (invoiceId: string, input: EditInvoiceInput) => Promise<void>;
}) {
  const [clientId, setClientId] = useState('');
  const [billingMonth, setBillingMonth] = useState('');
  const [workScope, setWorkScope] = useState('');
  const [billableHours, setBillableHours] = useState(10);
  const [subtotal, setSubtotal] = useState(50000);
  const [gstRatePct, setGstRatePct] = useState(18);
  const [tdsRatePct, setTdsRatePct] = useState(10);
  const [issueDate, setIssueDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [status, setStatus] = useState<InvoiceStatus>('sent');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!invoice) return;
    setClientId(invoice.clientId);
    setBillingMonth(invoice.billingMonth);
    setWorkScope(invoice.workScope);
    setBillableHours(invoice.billableHours);
    setSubtotal(invoice.subtotal);
    setGstRatePct(invoice.gstRatePct);
    setTdsRatePct(invoice.tdsRatePct);
    setIssueDate(invoice.issueDate);
    setDueDate(invoice.dueDate);
    setStatus(invoice.status);
  }, [invoice]);

  const showGstField =
    (complianceConfig?.gstEnabled ?? true) ||
    Boolean(invoice && invoice.gstAmount > 0);
  const showTdsField =
    (complianceConfig?.tdsEnabled ?? true) ||
    Boolean(invoice && invoice.tdsAmount > 0);
  const effectiveGstPct = showGstField ? gstRatePct : 0;
  const effectiveTdsPct = showTdsField ? tdsRatePct : 0;

  const preview = useMemo(
    () =>
      calculateInvoiceTotals(subtotal || 0, effectiveGstPct, effectiveTdsPct),
    [subtotal, effectiveGstPct, effectiveTdsPct]
  );

  if (!invoice) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!workScope.trim()) return;
    setSubmitting(true);
    try {
      await onSave(invoice.id, {
        clientId,
        billingMonth,
        workScope,
        billableHours,
        subtotal,
        gstRatePct: effectiveGstPct,
        tdsRatePct: effectiveTdsPct,
        issueDate,
        dueDate,
        status,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title={`Edit Bill · ${invoice.invoiceNumber}`}
      subtitle="Configured GST, TDS, Receivables, Ledger, and P&L update automatically"
      onClose={onClose}
      onSubmit={handleSubmit}
      submitting={submitting}
      submitLabel="Save Bill Changes"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className={LABEL_CLASS}>Client</label>
          <select
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            className={INPUT_CLASS}
          >
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={LABEL_CLASS}>Invoice Status</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as InvoiceStatus)}
            className={INPUT_CLASS}
          >
            <option value="draft">Draft</option>
            <option value="sent">Sent</option>
            <option value="overdue">Overdue</option>
            <option value="paid">Paid / Settled</option>
          </select>
        </div>
      </div>

      <div>
        <label className={LABEL_CLASS}>Engagement / Work Scope</label>
        <input
          type="text"
          required
          value={workScope}
          onChange={(e) => setWorkScope(e.target.value)}
          data-testid="edit-invoice-scope"
          className={INPUT_CLASS}
        />
      </div>

      <div
        className={`grid grid-cols-1 gap-3.5 ${
          showGstField && showTdsField
            ? 'sm:grid-cols-3'
            : showGstField || showTdsField
              ? 'sm:grid-cols-2'
              : 'sm:grid-cols-1'
        }`}
      >
        <div>
          <label className={LABEL_CLASS}>Bill Amount (₹)</label>
          <input
            type="number"
            min={0}
            value={subtotal}
            onChange={(e) => setSubtotal(Number(e.target.value))}
            data-testid="edit-invoice-subtotal"
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>
        {showGstField && (
          <div>
            <label className={LABEL_CLASS}>GST (%)</label>
            <input
              type="number"
              min={0}
              max={28}
              step={0.5}
              value={gstRatePct}
              onChange={(e) => setGstRatePct(Number(e.target.value))}
              className={`${INPUT_CLASS} font-mono`}
            />
            {complianceConfig && !complianceConfig.gstEnabled && (
              <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-1">
                GST is off globally; shown for this older bill.
              </p>
            )}
          </div>
        )}
        {showTdsField && (
          <div>
            <label className={LABEL_CLASS}>TDS (%)</label>
            <input
              type="number"
              min={0}
              max={30}
              step={0.5}
              value={tdsRatePct}
              onChange={(e) => setTdsRatePct(Number(e.target.value))}
              className={`${INPUT_CLASS} font-mono`}
            />
            {complianceConfig && !complianceConfig.tdsEnabled ? (
              <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-1">
                TDS is off globally; shown for this older bill.
              </p>
            ) : complianceConfig ? (
              <p className="text-[10px] text-slate-400 mt-1">
                From your TDS setup rules
              </p>
            ) : null}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className={LABEL_CLASS}>Billing Month</label>
          <input
            type="text"
            value={billingMonth}
            onChange={(e) => setBillingMonth(e.target.value)}
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>
        <div>
          <label className={LABEL_CLASS}>Issue Date</label>
          <input
            type="date"
            required
            value={issueDate}
            onChange={(e) => setIssueDate(e.target.value)}
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>
        <div>
          <label className={LABEL_CLASS}>Due Date</label>
          <input
            type="date"
            required
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>
      </div>

      <div
        className={`rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-800 p-4 grid gap-3 text-xs ${
          showGstField ? 'grid-cols-3' : 'grid-cols-2'
        }`}
      >
        {showGstField && (
          <div>
            <p className="text-slate-500 dark:text-slate-400">
              GST ({effectiveGstPct}%)
            </p>
            <p className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
              {formatCurrencyINR(preview.gstAmount)}
            </p>
          </div>
        )}
        <div>
          <p className="text-slate-500 dark:text-slate-400">
            {showGstField ? 'Gross Invoice' : 'Bill Amount'}
          </p>
          <p className="font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
            {formatCurrencyINR(preview.totalAmount)}
          </p>
        </div>
        <div>
          <p className="text-slate-500 dark:text-slate-400">
            {showTdsField ? 'Net Cash Receivable' : 'Total Receivable'}
          </p>
          <p className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">
            {formatCurrencyINR(preview.netReceivable)}
          </p>
        </div>
      </div>
    </ModalShell>
  );
}

/* =========================== 4. EDIT EXPENSE MODAL =========================== */
export function EditExpenseModal({
  expense,
  staff,
  clients,
  onClose,
  onSave,
}: {
  expense: FinanceExpense | null;
  staff: StaffMember[];
  clients: ClientSite[];
  onClose: () => void;
  onSave: (expenseId: string, input: EditExpenseInput) => Promise<void>;
}) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Site Travel');
  const [staffId, setStaffId] = useState('');
  const [clientId, setClientId] = useState('');
  const [expenseDate, setExpenseDate] = useState('');
  const [amount, setAmount] = useState(1000);
  const [gstItcAmount, setGstItcAmount] = useState(0);
  const [reimbursable, setReimbursable] = useState(true);
  const [status, setStatus] = useState<ExpenseStatus>('pending');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!expense) return;
    setTitle(expense.title);
    setCategory(expense.category);
    setStaffId(expense.staffId);
    setClientId(expense.clientId);
    setExpenseDate(expense.expenseDate);
    setAmount(expense.amount);
    setGstItcAmount(expense.gstItcAmount);
    setReimbursable(expense.reimbursable);
    setStatus(expense.status);
    setNotes(expense.notes);
  }, [expense]);

  if (!expense) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSubmitting(true);
    try {
      await onSave(expense.id, {
        title,
        category,
        staffId,
        clientId,
        expenseDate,
        amount,
        gstItcAmount,
        reimbursable,
        status,
        notes,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title="Edit Expense / Claim Entry"
      subtitle="Updates operating outflow, GST ITC credit, and client engagement cost"
      onClose={onClose}
      onSubmit={handleSubmit}
      submitting={submitting}
    >
      <div>
        <label className={LABEL_CLASS}>Expense Description</label>
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          data-testid="edit-expense-title"
          className={INPUT_CLASS}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className={LABEL_CLASS}>Category</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
            className={INPUT_CLASS}
          >
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={LABEL_CLASS}>Approval Status</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as ExpenseStatus)}
            className={INPUT_CLASS}
          >
            <option value="pending">Pending Review</option>
            <option value="approved">Approved</option>
            <option value="reimbursed">Reimbursed</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className={LABEL_CLASS}>Staff Member</label>
          <select
            value={staffId}
            onChange={(e) => setStaffId(e.target.value)}
            className={INPUT_CLASS}
          >
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={LABEL_CLASS}>Client Site</label>
          <select
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            className={INPUT_CLASS}
          >
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div>
          <label className={LABEL_CLASS}>Expense Date</label>
          <input
            type="date"
            required
            value={expenseDate}
            onChange={(e) => setExpenseDate(e.target.value)}
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>
        <div>
          <label className={LABEL_CLASS}>Amount (₹)</label>
          <input
            type="number"
            min={1}
            required
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>
        <div>
          <label className={LABEL_CLASS}>GST ITC (₹)</label>
          <input
            type="number"
            min={0}
            value={gstItcAmount}
            onChange={(e) => setGstItcAmount(Number(e.target.value))}
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>
      </div>

      <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
        <input
          type="checkbox"
          checked={reimbursable}
          onChange={(e) => setReimbursable(e.target.checked)}
          className="rounded border-slate-300 dark:border-slate-700 text-blue-600 dark:text-blue-400"
        />
        Staff reimbursable out-of-pocket claim
      </label>

      <div>
        <label className={LABEL_CLASS}>Notes / Voucher Ref</label>
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className={INPUT_CLASS}
        />
      </div>
    </ModalShell>
  );
}

/* =========================== 5. EDIT JOURNAL ENTRY MODAL =========================== */
export function EditJournalEntryModal({
  entry,
  clients,
  onClose,
  onSave,
}: {
  entry: JournalEntry | null;
  clients: ClientSite[];
  onClose: () => void;
  onSave: (entryId: string, input: EditJournalEntryInput) => Promise<void>;
}) {
  const [entryDate, setEntryDate] = useState('');
  const [narration, setNarration] = useState('');
  const [debitAccountCode, setDebitAccountCode] = useState('1010');
  const [creditAccountCode, setCreditAccountCode] = useState('4010');
  const [amount, setAmount] = useState(10000);
  const [clientId, setClientId] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!entry) return;
    setEntryDate(entry.entryDate);
    setNarration(entry.narration);
    setDebitAccountCode(entry.debitAccountCode);
    setCreditAccountCode(entry.creditAccountCode);
    setAmount(entry.amount);
    setClientId(entry.clientId);
    setError('');
  }, [entry]);

  if (!entry) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (debitAccountCode === creditAccountCode) {
      setError('Debit and Credit ledger accounts must be different.');
      return;
    }
    setSubmitting(true);
    try {
      await onSave(entry.id, {
        entryDate,
        narration,
        debitAccountCode,
        creditAccountCode,
        amount,
        clientId,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title={`Edit Journal Voucher · ${entry.voucherNumber}`}
      subtitle="Double-entry Trial Balance automatically re-verifies Dr = Cr"
      onClose={onClose}
      onSubmit={handleSubmit}
      submitting={submitting}
    >
      {error && (
        <p className="text-xs font-medium text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 rounded-xl px-3.5 py-2.5">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className={LABEL_CLASS}>Entry Date</label>
          <input
            type="date"
            required
            value={entryDate}
            onChange={(e) => setEntryDate(e.target.value)}
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>
        <div>
          <label className={LABEL_CLASS}>Amount (₹)</label>
          <input
            type="number"
            min={1}
            required
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>
        <div>
          <label className={LABEL_CLASS}>Client / Cost Center</label>
          <select
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            className={INPUT_CLASS}
          >
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className={LABEL_CLASS}>Debit Account (Dr)</label>
          <select
            value={debitAccountCode}
            onChange={(e) => {
              setDebitAccountCode(e.target.value);
              setError('');
            }}
            className={INPUT_CLASS}
          >
            {CHART_OF_ACCOUNTS.map((a) => (
              <option key={a.code} value={a.code}>
                {a.code} · {a.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={LABEL_CLASS}>Credit Account (Cr)</label>
          <select
            value={creditAccountCode}
            onChange={(e) => {
              setCreditAccountCode(e.target.value);
              setError('');
            }}
            className={INPUT_CLASS}
          >
            {CHART_OF_ACCOUNTS.map((a) => (
              <option key={a.code} value={a.code}>
                {a.code} · {a.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className={LABEL_CLASS}>Voucher Narration</label>
        <input
          type="text"
          required
          value={narration}
          onChange={(e) => setNarration(e.target.value)}
          className={INPUT_CLASS}
        />
      </div>
    </ModalShell>
  );
}

/* =========================== 6. EDIT BANK TX MODAL =========================== */
export function EditBankTxModal({
  tx,
  onClose,
  onSave,
}: {
  tx: BankTransaction | null;
  onClose: () => void;
  onSave: (txId: string, input: EditBankTxInput) => Promise<void>;
}) {
  const [accountId, setAccountId] = useState<BankAccountId>('bank_hdfc');
  const [txDate, setTxDate] = useState('');
  const [txType, setTxType] = useState<BankTxType>('credit');
  const [amount, setAmount] = useState(10000);
  const [counterparty, setCounterparty] = useState('');
  const [category, setCategory] = useState('');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('NEFT');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [reconciled, setReconciled] = useState(false);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!tx) return;
    setAccountId(tx.accountId);
    setTxDate(tx.txDate);
    setTxType(tx.txType);
    setAmount(tx.amount);
    setCounterparty(tx.counterparty);
    setCategory(tx.category);
    setPaymentMode(tx.paymentMode);
    setReferenceNumber(tx.referenceNumber);
    setReconciled(tx.reconciled);
    setNotes(tx.notes);
  }, [tx]);

  if (!tx) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!counterparty.trim()) return;
    setSubmitting(true);
    try {
      await onSave(tx.id, {
        accountId,
        txDate,
        txType,
        amount,
        counterparty,
        category,
        paymentMode,
        referenceNumber,
        reconciled,
        notes,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      title="Edit Bank & Cash Entry"
      subtitle="Closing bank balance and 30-day cashflow forecast recalculate immediately"
      onClose={onClose}
      onSubmit={handleSubmit}
      submitting={submitting}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className={LABEL_CLASS}>Bank / Cash Account</label>
          <select
            value={accountId}
            onChange={(e) => setAccountId(e.target.value as BankAccountId)}
            className={INPUT_CLASS}
          >
            {(Object.keys(BANK_ACCOUNT_META) as BankAccountId[]).map((id) => (
              <option key={id} value={id}>
                {BANK_ACCOUNT_META[id].name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={LABEL_CLASS}>Transaction Type</label>
          <select
            value={txType}
            onChange={(e) => setTxType(e.target.value as BankTxType)}
            className={INPUT_CLASS}
          >
            <option value="credit">Credit (Inflow / Receipt)</option>
            <option value="debit">Debit (Outflow / Payment)</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div>
          <label className={LABEL_CLASS}>Date</label>
          <input
            type="date"
            required
            value={txDate}
            onChange={(e) => setTxDate(e.target.value)}
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>
        <div>
          <label className={LABEL_CLASS}>Amount (₹)</label>
          <input
            type="number"
            min={1}
            required
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>
        <div>
          <label className={LABEL_CLASS}>Payment Mode</label>
          <select
            value={paymentMode}
            onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
            className={INPUT_CLASS}
          >
            {PAYMENT_MODES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className={LABEL_CLASS}>Counterparty</label>
          <input
            type="text"
            required
            value={counterparty}
            onChange={(e) => setCounterparty(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>
        <div>
          <label className={LABEL_CLASS}>UTR / Reference No.</label>
          <input
            type="text"
            required
            value={referenceNumber}
            onChange={(e) => setReferenceNumber(e.target.value)}
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className={LABEL_CLASS}>Category</label>
          <input
            type="text"
            required
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>
        <div className="flex items-end pb-2">
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={reconciled}
              onChange={(e) => setReconciled(e.target.checked)}
              className="rounded border-slate-300 dark:border-slate-700 text-blue-600 dark:text-blue-400"
            />
            Marked as bank statement reconciled
          </label>
        </div>
      </div>

      <div>
        <label className={LABEL_CLASS}>Notes</label>
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className={INPUT_CLASS}
        />
      </div>
    </ModalShell>
  );
}
