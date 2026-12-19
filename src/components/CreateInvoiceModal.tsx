import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { ClientSite, ComplianceConfig } from '../types';
import { NewInvoiceInput } from '../hooks/useNextaWorkspace';
import { formatCurrencyINR } from '../utils/calculations';
import {
  formatClientDefaultScope,
  getDefaultBillingTaxRates,
} from '../utils/compliance';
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
  complianceConfig: ComplianceConfig;
  defaultBillingMonth: string;
  onSubmit: (input: NewInvoiceInput) => Promise<void>;
}

export function CreateInvoiceModal({
  isOpen,
  onClose,
  clients,
  complianceConfig,
  defaultBillingMonth,
  onSubmit,
}: CreateInvoiceModalProps) {
  const defaultRates = useMemo(
    () => getDefaultBillingTaxRates(complianceConfig),
    [complianceConfig]
  );

  const [clientId, setClientId] = useState(clients[0]?.id || '');
  const [billingMonth, setBillingMonth] = useState(
    defaultBillingMonth || currentMonthKey()
  );
  const [workScope, setWorkScope] = useState('');
  const [subtotal, setSubtotal] = useState('');
  const [gstRatePct, setGstRatePct] = useState(String(defaultRates.gstRatePct));
  const [selectedTdsId, setSelectedTdsId] = useState(defaultRates.tdsOptionId);
  const [tdsRatePct, setTdsRatePct] = useState(String(defaultRates.tdsRatePct));
  const [issueDate, setIssueDate] = useState(() => todayIsoDate());
  const [dueDate, setDueDate] = useState(() =>
    addDaysIsoDate(todayIsoDate(), 15)
  );
  const [status, setStatus] = useState<'draft' | 'sent'>('sent');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const applyClientDefaults = (client?: ClientSite) => {
    if (!client) return;
    setWorkScope(formatClientDefaultScope(client));
    if (typeof client.agreedAmount === 'number' && client.agreedAmount > 0) {
      setSubtotal(String(client.agreedAmount));
    }
  };

  // Re-initialize defaults whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    const nextRates = getDefaultBillingTaxRates(complianceConfig);
    setGstRatePct(String(nextRates.gstRatePct));
    setSelectedTdsId(nextRates.tdsOptionId);
    setTdsRatePct(String(nextRates.tdsRatePct));
    setBillingMonth(defaultBillingMonth || currentMonthKey());
    setError('');

    const targetClient =
      clients.find((c) => c.id === clientId) || clients[0];
    if (targetClient) {
      setClientId(targetClient.id);
      setWorkScope(formatClientDefaultScope(targetClient));
      setSubtotal(
        typeof targetClient.agreedAmount === 'number' &&
          targetClient.agreedAmount > 0
          ? String(targetClient.agreedAmount)
          : ''
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === clientId) || clients[0],
    [clients, clientId]
  );

  const activeTdsLabel = useMemo(() => {
    if (selectedTdsId === 'custom') return `Custom (${tdsRatePct || 0}%)`;
    const match = complianceConfig.tdsOptions.find(
      (o) => o.id === selectedTdsId
    );
    return match ? `Sec ${match.section} · ${match.ratePct}%` : `${tdsRatePct || 0}%`;
  }, [complianceConfig.tdsOptions, selectedTdsId, tdsRatePct]);

  const gstEnabled = complianceConfig.gstEnabled;
  const tdsEnabled = complianceConfig.tdsEnabled;
  const effectiveGstRate = gstEnabled ? Number(gstRatePct) || 0 : 0;
  const effectiveTdsRate = tdsEnabled ? Number(tdsRatePct) || 0 : 0;

  const previewTotals = useMemo(
    () =>
      calculateInvoiceTotals(
        Number(subtotal) || 0,
        effectiveGstRate,
        effectiveTdsRate
      ),
    [subtotal, effectiveGstRate, effectiveTdsRate]
  );

  if (!isOpen) return null;

  const cgstAmt = Math.round(previewTotals.gstAmount / 2);
  const sgstAmt = previewTotals.gstAmount - cgstAmt;

  const handleClientChange = (nextClientId: string) => {
    setClientId(nextClientId);
    const nextClient = clients.find((c) => c.id === nextClientId);
    applyClientDefaults(nextClient);
  };

  const handleTdsSelect = (nextId: string) => {
    setSelectedTdsId(nextId);
    if (nextId === 'custom') return;
    const opt = complianceConfig.tdsOptions.find((o) => o.id === nextId);
    if (opt) setTdsRatePct(String(opt.ratePct));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const activeClientId = clientId || clients[0]?.id || '';
    if (!activeClientId) {
      setError('Please select a client first.');
      return;
    }
    if (workScope.trim().length < 2) {
      setError('Enter the services included in this bill.');
      return;
    }
    const cleanSubtotal = Number(subtotal);
    if (Number.isNaN(cleanSubtotal) || cleanSubtotal <= 0) {
      setError('Enter an agreed bill amount greater than ₹0.');
      return;
    }
    const cleanGst = gstEnabled ? Number(gstRatePct) : 0;
    const cleanTds = tdsEnabled ? Number(tdsRatePct) : 0;
    if (
      (gstEnabled && (Number.isNaN(cleanGst) || cleanGst < 0 || cleanGst > 28)) ||
      (tdsEnabled && (Number.isNaN(cleanTds) || cleanTds < 0 || cleanTds > 30))
    ) {
      setError('GST rate (0–28%) and TDS rate (0–30%) must be valid numbers.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        clientId: activeClientId,
        billingMonth: billingMonth.trim() || currentMonthKey(),
        workScope: workScope.trim(),
        billableHours: 0,
        subtotal: cleanSubtotal,
        gstRatePct: cleanGst,
        tdsRatePct: cleanTds,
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
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-invoice-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full shadow-xl overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2
              id="create-invoice-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Create Client Bill
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Client services and agreed fee auto-fill below — you can edit the amount for this bill anytime.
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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <label
                htmlFor="inv-client-select"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Client
              </label>
              <select
                id="inv-client-select"
                value={clientId}
                onChange={(e) => handleClientChange(e.target.value)}
                data-testid="inv-client-select"
                className="w-full h-10 px-3 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              >
                {clients.length === 0 ? (
                  <option value="">Add a client in Practice Setup first</option>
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
                className="w-full h-10 px-3 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="inv-scope-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Services Included
            </label>
            <input
              id="inv-scope-input"
              type="text"
              value={workScope}
              onChange={(e) => setWorkScope(e.target.value)}
              data-testid="inv-scope-input"
              placeholder="e.g., GST & Tax Filing, Statutory Audit"
              className="w-full h-10 px-3 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          <div
            className={`grid grid-cols-1 gap-3.5 ${
              gstEnabled && tdsEnabled
                ? 'sm:grid-cols-3'
                : gstEnabled || tdsEnabled
                  ? 'sm:grid-cols-2'
                  : 'sm:grid-cols-1'
            }`}
          >
            <div>
              <label
                htmlFor="inv-subtotal-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Bill Amount (₹)
              </label>
              <input
                id="inv-subtotal-input"
                type="number"
                step="1"
                min="1"
                value={subtotal}
                onChange={(e) => setSubtotal(e.target.value)}
                data-testid="inv-subtotal-input"
                placeholder="e.g., 50000"
                className="w-full h-10 px-3 text-sm font-mono font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
              {selectedClient &&
                typeof selectedClient.agreedAmount === 'number' &&
                selectedClient.agreedAmount > 0 && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Agreed fee: {formatCurrencyINR(selectedClient.agreedAmount)} — editable
                  </p>
                )}
            </div>

            {gstEnabled && (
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
                  step="0.5"
                  value={gstRatePct}
                  onChange={(e) => setGstRatePct(e.target.value)}
                  data-testid="inv-gst-input"
                  className="w-full h-10 px-3 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            )}

            {tdsEnabled && (
              <div>
                <label
                  htmlFor="inv-tds-select"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  TDS Rule
                </label>
                <select
                  id="inv-tds-select"
                  value={selectedTdsId}
                  onChange={(e) => handleTdsSelect(e.target.value)}
                  data-testid="inv-tds-select"
                  className="w-full h-10 px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {complianceConfig.tdsOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.section} ({opt.ratePct}%)
                    </option>
                  ))}
                  <option value="custom">Custom %</option>
                </select>
              </div>
            )}
          </div>

          {tdsEnabled && selectedTdsId === 'custom' && (
            <div className="max-w-[160px]">
              <label
                htmlFor="inv-tds-custom"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Custom TDS Rate (%)
              </label>
              <input
                id="inv-tds-custom"
                type="number"
                min="0"
                max="30"
                step="0.5"
                value={tdsRatePct}
                onChange={(e) => setTdsRatePct(e.target.value)}
                className="w-full h-9 px-3 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="inv-issue-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Bill Date
              </label>
              <input
                id="inv-issue-input"
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full h-10 px-2.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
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
                className="w-full h-10 px-2.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
              />
            </div>

            <div>
              <label
                htmlFor="inv-status-select"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Status
              </label>
              <select
                id="inv-status-select"
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as 'draft' | 'sent')
                }
                className="w-full h-10 px-2.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <option value="sent">Sent to Client</option>
                <option value="draft">Save as Draft</option>
              </select>
            </div>
          </div>

          {/* Live Bill Summary */}
          <div
            data-testid="create-invoice-summary"
            className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-1.5 text-xs"
          >
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
              <span>{gstEnabled || tdsEnabled ? 'Agreed Fee Amount' : 'Bill Amount'}</span>
              <span className="font-mono tabular-nums">
                {formatCurrencyINR(previewTotals.subtotal)}
              </span>
            </div>
            {gstEnabled && (
              complianceConfig.gstMode === 'igst' ? (
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                  <span>IGST ({effectiveGstRate}%)</span>
                  <span className="font-mono tabular-nums">
                    + {formatCurrencyINR(previewTotals.gstAmount)}
                  </span>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                    <span>CGST ({effectiveGstRate / 2}%)</span>
                    <span className="font-mono tabular-nums">
                      + {formatCurrencyINR(cgstAmt)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                    <span>SGST ({effectiveGstRate / 2}%)</span>
                    <span className="font-mono tabular-nums">
                      + {formatCurrencyINR(sgstAmt)}
                    </span>
                  </div>
                </>
              )
            )}
            {tdsEnabled && (
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                <span>Less TDS ({activeTdsLabel})</span>
                <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400">
                  − {formatCurrencyINR(previewTotals.tdsAmount)}
                </span>
              </div>
            )}
            <div className="pt-2 mt-1.5 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between font-semibold text-slate-900 dark:text-slate-100">
              <span>{tdsEnabled ? 'Net Receivable' : 'Total Receivable'}</span>
              <span className="font-mono tabular-nums text-sm">
                {formatCurrencyINR(previewTotals.netReceivable)}
              </span>
            </div>
          </div>

          {error && (
            <p className="text-xs text-red-700 dark:text-red-400 font-medium">
              {error}
            </p>
          )}

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800/80">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/70"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              data-testid="submit-create-invoice-btn"
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60"
            >
              {submitting ? 'Creating...' : 'Create Bill'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
