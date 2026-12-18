import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, X } from 'lucide-react';
import { ClientSite, DutyLog } from '../types';
import { NewInvoiceInput } from '../hooks/useNextaWorkspace';
import { formatCurrencyINR } from '../utils/calculations';
import { calculateInvoiceTotals } from '../utils/finance';
import {
  addDaysIsoDate,
  currentMonthKey,
  todayIsoDate,
} from '../utils/seedDetection';

interface CreateInvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  clients: ClientSite[];
  dutyLogs: DutyLog[];
  defaultBillingMonth: string;
  onSubmit: (input: NewInvoiceInput) => Promise<void>;
}

const DEFAULT_BILLING_RATE_INR = 3200;

export function CreateInvoiceModal({
  isOpen,
  onClose,
  clients,
  dutyLogs,
  defaultBillingMonth,
  onSubmit,
}: CreateInvoiceModalProps) {
  const [clientId, setClientId] = useState(clients[0]?.id || '');
  const [billingMonth, setBillingMonth] = useState(
    defaultBillingMonth || currentMonthKey()
  );
  const [workScope, setWorkScope] = useState('');
  const [billableHours, setBillableHours] = useState('16');
  const [subtotal, setSubtotal] = useState('51200');
  const [gstRatePct, setGstRatePct] = useState('18');
  const [tdsRatePct, setTdsRatePct] = useState('10');
  const [issueDate, setIssueDate] = useState(() => todayIsoDate());
  const [dueDate, setDueDate] = useState(() => addDaysIsoDate(todayIsoDate(), 15));
  const [status, setStatus] = useState<'draft' | 'sent'>('sent');
  const [autoFillNote, setAutoFillNote] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!clientId && clients.length > 0) {
      setClientId(clients[0].id);
    } else if (clientId && clients.length > 0 && !clients.some((c) => c.id === clientId)) {
      setClientId(clients[0].id);
    }
  }, [clients, clientId]);

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === clientId) || clients[0],
    [clients, clientId]
  );

  const loggedHoursForClient = useMemo(() => {
    if (!selectedClient) return 0;
    const total = dutyLogs
      .filter((l) => l.clientId === selectedClient.id)
      .reduce((sum, l) => sum + l.hoursWorked, 0);
    return Number(total.toFixed(1));
  }, [dutyLogs, selectedClient]);

  const previewTotals = useMemo(
    () =>
      calculateInvoiceTotals(
        Number(subtotal) || 0,
        Number(gstRatePct) || 0,
        Number(tdsRatePct) || 0
      ),
    [subtotal, gstRatePct, tdsRatePct]
  );

  if (!isOpen) return null;

  const handleAutoFillFromSiteHours = () => {
    if (!selectedClient) return;
    const effectiveHours = loggedHoursForClient > 0 ? loggedHoursForClient : 12;
    const computedSubtotal = Math.round(
      effectiveHours * DEFAULT_BILLING_RATE_INR
    );
    setBillableHours(String(effectiveHours));
    setSubtotal(String(computedSubtotal));
    if (!workScope.trim()) {
      setWorkScope(
        `${selectedClient.workCategory} — On-Site Field Engagement`
      );
    }
    setAutoFillNote(
      loggedHoursForClient > 0
        ? `Pulled ${loggedHoursForClient.toFixed(1)} verified site hours × ${formatCurrencyINR(DEFAULT_BILLING_RATE_INR)}/hr for ${selectedClient.name}.`
        : `No logged shifts yet for ${selectedClient.name}; populated standard 12h retainer baseline.`
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const activeClientId = clientId || clients[0]?.id || '';
    if (!activeClientId) {
      setError('Please select a client site.');
      return;
    }
    if (workScope.trim().length < 2) {
      setError('Enter a clear engagement work scope (at least 2 characters).');
      return;
    }
    const cleanHours = Number(billableHours);
    if (Number.isNaN(cleanHours) || cleanHours < 0 || cleanHours > 5000) {
      setError('Billable hours must be a valid number between 0 and 5000.');
      return;
    }
    const cleanSubtotal = Number(subtotal);
    if (Number.isNaN(cleanSubtotal) || cleanSubtotal <= 0) {
      setError('Taxable subtotal must be greater than ₹0.');
      return;
    }
    const cleanGst = Number(gstRatePct);
    const cleanTds = Number(tdsRatePct);
    if (
      Number.isNaN(cleanGst) ||
      cleanGst < 0 ||
      cleanGst > 28 ||
      Number.isNaN(cleanTds) ||
      cleanTds < 0 ||
      cleanTds > 30
    ) {
      setError('GST rate (0–28%) and TDS rate (0–30%) must be valid.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        clientId: activeClientId,
        billingMonth: billingMonth.trim() || currentMonthKey(),
        workScope: workScope.trim(),
        billableHours: cleanHours,
        subtotal: cleanSubtotal,
        gstRatePct: cleanGst,
        tdsRatePct: cleanTds,
        issueDate,
        dueDate,
        status,
      });
      setWorkScope('');
      setAutoFillNote('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-invoice-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-xl w-full shadow-lg overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2
              id="create-invoice-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Create Client Tax Invoice
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Compute GST (SAC 998221) and TDS Sec 194J directly from site engagement hours.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close create invoice dialog"
            className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 rounded-md"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-end">
            <div className="sm:col-span-2">
              <label
                htmlFor="inv-client-select"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Client Engagement
              </label>
              <select
                id="inv-client-select"
                value={clientId}
                onChange={(e) => {
                  setClientId(e.target.value);
                  setAutoFillNote('');
                }}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              >
                {clients.length === 0 ? (
                  <option value="">Add a client site in Practice Setup first</option>
                ) : (
                  clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.siteCode})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <button
                type="button"
                onClick={handleAutoFillFromSiteHours}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 border border-blue-200 dark:border-blue-400/30 rounded-lg hover:bg-blue-100 transition-colors whitespace-nowrap"
              >
                <Calculator className="w-3.5 h-3.5 shrink-0" />
                Auto-Fill Site Hrs
              </button>
            </div>
          </div>

          {autoFillNote && (
            <p className="text-xs text-blue-800 dark:text-blue-200 bg-blue-50/70 border border-blue-100 rounded-lg px-3 py-2">
              {autoFillNote}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <label
                htmlFor="inv-scope-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Engagement / Work Scope
              </label>
              <input
                id="inv-scope-input"
                type="text"
                value={workScope}
                onChange={(e) => setWorkScope(e.target.value)}
                placeholder="e.g., Statutory Audit & GST Reconciliation"
                className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            <div>
              <label
                htmlFor="inv-month-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Billing Month
              </label>
              <input
                id="inv-month-input"
                type="text"
                value={billingMonth}
                onChange={(e) => setBillingMonth(e.target.value)}
                placeholder={currentMonthKey()}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 dark:border-slate-800 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label
                htmlFor="inv-hours-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Billable Hrs
              </label>
              <input
                id="inv-hours-input"
                type="number"
                step="0.1"
                min="0"
                max="5000"
                value={billableHours}
                onChange={(e) => setBillableHours(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 dark:border-slate-800 rounded-lg"
              />
            </div>

            <div>
              <label
                htmlFor="inv-subtotal-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Subtotal (₹)
              </label>
              <input
                id="inv-subtotal-input"
                type="number"
                step="1"
                min="1"
                value={subtotal}
                onChange={(e) => setSubtotal(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 dark:border-slate-800 rounded-lg"
              />
            </div>

            <div>
              <label
                htmlFor="inv-gst-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                GST (%)
              </label>
              <input
                id="inv-gst-input"
                type="number"
                min="0"
                max="28"
                value={gstRatePct}
                onChange={(e) => setGstRatePct(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 dark:border-slate-800 rounded-lg"
              />
            </div>

            <div>
              <label
                htmlFor="inv-tds-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                TDS 194J (%)
              </label>
              <input
                id="inv-tds-input"
                type="number"
                min="0"
                max="30"
                value={tdsRatePct}
                onChange={(e) => setTdsRatePct(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 dark:border-slate-800 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="inv-issue-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Issue Date
              </label>
              <input
                id="inv-issue-input"
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 dark:border-slate-800 rounded-lg"
              />
            </div>

            <div>
              <label
                htmlFor="inv-due-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Due Date
              </label>
              <input
                id="inv-due-input"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono border border-slate-200 dark:border-slate-800 rounded-lg"
              />
            </div>

            <div>
              <label
                htmlFor="inv-status-select"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Initial Status
              </label>
              <select
                id="inv-status-select"
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as 'draft' | 'sent')
                }
                className="w-full px-2.5 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
              >
                <option value="sent">Sent to Client</option>
                <option value="draft">Save as Draft</option>
              </select>
            </div>
          </div>

          {/* Live Statutory Tax Preview */}
          <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
              <span>Taxable Professional Fee</span>
              <span className="font-mono tabular-nums">
                {formatCurrencyINR(previewTotals.subtotal)}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
              <span>Output GST ({gstRatePct || 0}%)</span>
              <span className="font-mono tabular-nums">
                + {formatCurrencyINR(previewTotals.gstAmount)}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
              <span>Less TDS Receivable (Sec 194J · {tdsRatePct || 0}%)</span>
              <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400">
                − {formatCurrencyINR(previewTotals.tdsAmount)}
              </span>
            </div>
            <div className="pt-1.5 mt-1.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between font-semibold text-slate-900 dark:text-slate-100">
              <span>Net Cash Receivable</span>
              <span className="font-mono tabular-nums text-sm">
                {formatCurrencyINR(previewTotals.netReceivable)}
              </span>
            </div>
          </div>

          {error && <p className="text-xs text-red-700 dark:text-red-400 font-medium">{error}</p>}

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800/80">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/70"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 rounded-lg hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-60"
            >
              {submitting ? 'Generating...' : 'Generate Invoice'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
