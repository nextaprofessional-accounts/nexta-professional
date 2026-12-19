import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  ComplianceCheckItem,
  ComplianceConfig,
  ComplianceFrequency,
  ComplianceTdsOption,
  GstMode,
} from '../../types';
import { COMPLIANCE_LIMITS } from '../../utils/compliance';

interface ComplianceConfigPanelProps {
  config: ComplianceConfig;
  onSave: (next: Partial<ComplianceConfig>) => Promise<void>;
  onReset: () => Promise<void>;
  compact?: boolean;
}

const FREQUENCIES: ComplianceFrequency[] = ['Monthly', 'Quarterly', 'Annual'];

const INPUT_CLS =
  'h-9 px-3 text-xs text-slate-900 dark:text-slate-100 bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-700 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed transition-colors';

function ToggleSwitch({
  checked,
  onChange,
  label,
  testId,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  testId?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      data-testid={testId}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2.5 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 rounded-full"
    >
      <span
        className={`text-[11px] font-bold tracking-wide uppercase tabular-nums min-w-[26px] text-right ${
          checked
            ? 'text-emerald-700 dark:text-emerald-400'
            : 'text-slate-400 dark:text-slate-500'
        }`}
      >
        {checked ? 'ON' : 'OFF'}
      </span>
      <span
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
          checked
            ? 'bg-emerald-600 dark:bg-emerald-500'
            : 'bg-slate-300 dark:bg-slate-700'
        }`}
      >
        <span
          className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-sm transition-transform ${
            checked ? 'translate-x-[22px]' : 'translate-x-[3px]'
          }`}
        />
      </span>
    </button>
  );
}

export function ComplianceConfigPanel({
  config,
  onSave,
  onReset,
  compact = false,
}: ComplianceConfigPanelProps) {
  const [draft, setDraft] = useState<ComplianceConfig>(config);
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);

  // Add-row inputs for custom TDS & compliance item
  const [newTdsSection, setNewTdsSection] = useState('');
  const [newTdsLabel, setNewTdsLabel] = useState('');
  const [newTdsRate, setNewTdsRate] = useState('10');
  const [newItemLabel, setNewItemLabel] = useState('');
  const [newItemFreq, setNewItemFreq] = useState<ComplianceFrequency>('Monthly');
  const [newItemDueDay, setNewItemDueDay] = useState('15');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    setDraft(config);
  }, [config]);

  const hasChanges = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(config),
    [draft, config]
  );

  const updateDraft = (patch: Partial<ComplianceConfig>) => {
    setSavedFlag(false);
    setFormError('');
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const handleUpdateTdsOption = (
    id: string,
    patch: Partial<ComplianceTdsOption>
  ) => {
    setSavedFlag(false);
    setDraft((prev) => ({
      ...prev,
      tdsOptions: prev.tdsOptions.map((opt) =>
        opt.id === id ? { ...opt, ...patch } : opt
      ),
    }));
  };

  const handleRemoveTdsOption = (id: string) => {
    if (draft.tdsOptions.length <= 1) {
      setFormError('Keep at least one TDS option in the list.');
      return;
    }
    setSavedFlag(false);
    setDraft((prev) => {
      const next = prev.tdsOptions.filter((opt) => opt.id !== id);
      const nextDefault =
        prev.defaultTdsOptionId === id ? next[0].id : prev.defaultTdsOptionId;
      return {
        ...prev,
        tdsOptions: next,
        defaultTdsOptionId: nextDefault,
      };
    });
  };

  const handleAddTdsOption = () => {
    const section = newTdsSection.trim() || 'Custom';
    const label = newTdsLabel.trim();
    const rate = Number(newTdsRate);
    if (!label) {
      setFormError('Enter a description for the custom TDS rule.');
      return;
    }
    if (Number.isNaN(rate) || rate < 0 || rate > 30) {
      setFormError('TDS rate must be between 0% and 30%.');
      return;
    }
    if (draft.tdsOptions.length >= COMPLIANCE_LIMITS.maxTdsOptions) {
      setFormError(
        `Maximum of ${COMPLIANCE_LIMITS.maxTdsOptions} TDS options allowed.`
      );
      return;
    }
    const id = `tds_custom_${Date.now().toString(36)}`;
    setSavedFlag(false);
    setFormError('');
    setDraft((prev) => ({
      ...prev,
      tdsOptions: [
        ...prev.tdsOptions,
        {
          id,
          section: section.slice(0, COMPLIANCE_LIMITS.sectionMax),
          label: label.slice(0, COMPLIANCE_LIMITS.labelMax),
          ratePct: Number(rate.toFixed(2)),
        },
      ],
    }));
    setNewTdsSection('');
    setNewTdsLabel('');
    setNewTdsRate('10');
  };

  const handleUpdateCheckItem = (
    id: string,
    patch: Partial<ComplianceCheckItem>
  ) => {
    setSavedFlag(false);
    setDraft((prev) => ({
      ...prev,
      complianceItems: prev.complianceItems.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    }));
  };

  const handleRemoveCheckItem = (id: string) => {
    setSavedFlag(false);
    setDraft((prev) => ({
      ...prev,
      complianceItems: prev.complianceItems.filter((item) => item.id !== id),
    }));
  };

  const handleAddCheckItem = () => {
    const label = newItemLabel.trim();
    const dueDay = Math.max(1, Math.min(31, Math.round(Number(newItemDueDay) || 15)));
    if (!label) {
      setFormError('Enter a name for the compliance item.');
      return;
    }
    if (draft.complianceItems.length >= COMPLIANCE_LIMITS.maxComplianceItems) {
      setFormError(
        `Maximum of ${COMPLIANCE_LIMITS.maxComplianceItems} compliance items allowed.`
      );
      return;
    }
    const id = `cmp_custom_${Date.now().toString(36)}`;
    setSavedFlag(false);
    setFormError('');
    setDraft((prev) => ({
      ...prev,
      complianceItems: [
        ...prev.complianceItems,
        {
          id,
          label: label.slice(0, COMPLIANCE_LIMITS.itemLabelMax),
          frequency: newItemFreq,
          dueDay,
          enabled: true,
        },
      ],
    }));
    setNewItemLabel('');
    setNewItemDueDay('15');
  };

  const handleToggleAllComplianceItems = (enabled: boolean) => {
    setSavedFlag(false);
    setDraft((prev) => ({
      ...prev,
      complianceItems: prev.complianceItems.map((item) => ({
        ...item,
        enabled,
      })),
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    setFormError('');
    try {
      await onSave(draft);
      setSavedFlag(true);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    setFormError('');
    try {
      await onReset();
      setSavedFlag(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      data-testid="compliance-config-panel"
      className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden"
    >
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800/80 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Tax &amp; Compliance Setup
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Choose default GST, TDS sections, and compliance filings used across billing, ledgers, and tax reports.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {savedFlag && !hasChanges && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <Check className="w-3.5 h-3.5" />
              Saved
            </span>
          )}
          {hasChanges && (
            <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
              Unsaved changes
            </span>
          )}
          <button
            type="button"
            onClick={handleReset}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            data-testid="save-compliance-config-btn"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>

      {formError && (
        <div className="mx-6 mt-4 px-3.5 py-2 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 rounded-lg">
          {formError}
        </div>
      )}

      <div className={`p-6 space-y-6 ${compact ? '' : 'divide-y divide-slate-100 dark:divide-slate-800/80'}`}>
        {/* 1. GST Master Switch & Income Tax Provision */}
        <div className="space-y-4">
          <div
            className={`p-4 rounded-xl border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              draft.gstEnabled
                ? 'border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/20'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40'
            }`}
          >
            <div className="space-y-0.5">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                GST (Goods &amp; Services Tax)
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {draft.gstEnabled
                  ? 'Active on new bills, invoice PDFs, and GSTR-3B / GSTR-1 tax schedules.'
                  : 'Turned OFF globally — hidden from billing forms, invoice previews, and tax reports.'}
              </p>
            </div>
            <ToggleSwitch
              checked={draft.gstEnabled}
              onChange={(next) => updateDraft({ gstEnabled: next })}
              label="Enable or disable GST globally"
              testId="toggle-gst-master"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className={draft.gstEnabled ? '' : 'opacity-50'}>
              <label
                htmlFor="cmp-gst-rate"
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Default GST (%)
              </label>
              <input
                id="cmp-gst-rate"
                type="number"
                min={0}
                max={28}
                step="0.5"
                disabled={!draft.gstEnabled}
                value={draft.gstRatePct}
                onChange={(e) =>
                  updateDraft({ gstRatePct: Number(e.target.value) || 0 })
                }
                className={`${INPUT_CLS} w-full font-mono tabular-nums`}
              />
            </div>

            <div className={draft.gstEnabled ? '' : 'opacity-50'}>
              <label
                htmlFor="cmp-gst-mode"
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                GST Type
              </label>
              <select
                id="cmp-gst-mode"
                disabled={!draft.gstEnabled}
                value={draft.gstMode}
                onChange={(e) =>
                  updateDraft({ gstMode: e.target.value as GstMode })
                }
                className={`${INPUT_CLS} w-full`}
              >
                <option value="cgst_sgst">CGST + SGST</option>
                <option value="igst">IGST</option>
              </select>
            </div>

            <div className={draft.gstEnabled ? '' : 'opacity-50'}>
              <label
                htmlFor="cmp-sac-code"
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Default SAC Code
              </label>
              <input
                id="cmp-sac-code"
                type="text"
                disabled={!draft.gstEnabled}
                maxLength={COMPLIANCE_LIMITS.sacCodeMax}
                value={draft.sacCode}
                onChange={(e) => updateDraft({ sacCode: e.target.value })}
                className={`${INPUT_CLS} w-full font-mono`}
              />
            </div>

            <div>
              <label
                htmlFor="cmp-it-rate"
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Income Tax Prov. (%)
              </label>
              <input
                id="cmp-it-rate"
                type="number"
                min={0}
                max={50}
                step="0.5"
                value={draft.incomeTaxRatePct}
                onChange={(e) =>
                  updateDraft({ incomeTaxRatePct: Number(e.target.value) || 0 })
                }
                className={`${INPUT_CLS} w-full font-mono tabular-nums`}
              />
            </div>
          </div>
        </div>

        {/* 2. TDS Master Switch & Custom Sections */}
        <div className={compact ? 'space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800/80' : 'pt-6 space-y-4'}>
          <div
            className={`p-4 rounded-xl border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              draft.tdsEnabled
                ? 'border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/20'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40'
            }`}
          >
            <div className="space-y-0.5">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                TDS (Tax Deducted at Source)
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {draft.tdsEnabled
                  ? 'Active on new bills, invoice PDFs, and Form 26AS TDS credit schedules.'
                  : 'Turned OFF globally — hidden from billing forms, invoice previews, and tax reports.'}
              </p>
            </div>
            <ToggleSwitch
              checked={draft.tdsEnabled}
              onChange={(next) => updateDraft({ tdsEnabled: next })}
              label="Enable or disable TDS globally"
              testId="toggle-tds-master"
            />
          </div>

          <div className={`space-y-4 ${draft.tdsEnabled ? '' : 'opacity-50 pointer-events-none select-none'}`}>
          <div className="max-w-md">
            <div>
              <label
                htmlFor="cmp-default-tds"
                className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1"
              >
                Default TDS Rule for New Bills
              </label>
              <select
                id="cmp-default-tds"
                value={draft.defaultTdsOptionId}
                onChange={(e) =>
                  updateDraft({ defaultTdsOptionId: e.target.value })
                }
                disabled={!draft.tdsEnabled}
                data-testid="compliance-default-tds-select"
                className={`${INPUT_CLS} w-full disabled:opacity-50`}
              >
                {draft.tdsOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.section} — {opt.ratePct}% ({opt.label})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/70 dark:bg-slate-800/55 border-b border-slate-200/80 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-medium">
                  <th className="py-2.5 px-3">Section</th>
                  <th className="py-2.5 px-3">Description</th>
                  <th className="py-2.5 px-3 text-right w-28">Rate (%)</th>
                  <th className="py-2.5 px-3 text-center w-20">Default</th>
                  <th className="py-2.5 px-3 text-right w-14">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {draft.tdsOptions.map((opt) => {
                  const isDefault = draft.defaultTdsOptionId === opt.id;
                  return (
                    <tr key={opt.id} className="hover:bg-slate-50/40 dark:hover:bg-slate-800/30">
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          value={opt.section}
                          maxLength={COMPLIANCE_LIMITS.sectionMax}
                          onChange={(e) =>
                            handleUpdateTdsOption(opt.id, {
                              section: e.target.value,
                            })
                          }
                          aria-label={`TDS section ${opt.section}`}
                          className={`${INPUT_CLS} h-8 w-28 font-mono`}
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          value={opt.label}
                          maxLength={COMPLIANCE_LIMITS.labelMax}
                          onChange={(e) =>
                            handleUpdateTdsOption(opt.id, {
                              label: e.target.value,
                            })
                          }
                          aria-label={`TDS description for ${opt.section}`}
                          className={`${INPUT_CLS} h-8 w-full min-w-[180px]`}
                        />
                      </td>
                      <td className="py-2 px-3 text-right">
                        <input
                          type="number"
                          min={0}
                          max={30}
                          step="0.5"
                          value={opt.ratePct}
                          onChange={(e) =>
                            handleUpdateTdsOption(opt.id, {
                              ratePct: Math.max(
                                0,
                                Math.min(30, Number(e.target.value) || 0)
                              ),
                            })
                          }
                          aria-label={`TDS rate for ${opt.section}`}
                          className={`${INPUT_CLS} h-8 w-20 text-right font-mono tabular-nums`}
                        />
                      </td>
                      <td className="py-2 px-3 text-center">
                        <input
                          type="radio"
                          name="default-tds-option"
                          checked={isDefault}
                          onChange={() =>
                            updateDraft({ defaultTdsOptionId: opt.id })
                          }
                          aria-label={`Set ${opt.section} as default TDS`}
                          className="w-4 h-4 text-blue-600"
                        />
                      </td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleRemoveTdsOption(opt.id)}
                          aria-label={`Remove ${opt.section}`}
                          className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-md"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Add Custom TDS Row */}
          <div className="flex flex-wrap items-end gap-2.5 pt-1">
            <div className="w-28">
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                New Section
              </label>
              <input
                type="text"
                value={newTdsSection}
                onChange={(e) => setNewTdsSection(e.target.value)}
                placeholder="e.g. 194I"
                className={`${INPUT_CLS} w-full font-mono`}
              />
            </div>
            <div className="flex-1 min-w-[180px]">
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Description
              </label>
              <input
                type="text"
                value={newTdsLabel}
                onChange={(e) => setNewTdsLabel(e.target.value)}
                placeholder="e.g. Rent of office premises"
                className={`${INPUT_CLS} w-full`}
              />
            </div>
            <div className="w-24">
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Rate (%)
              </label>
              <input
                type="number"
                min={0}
                max={30}
                step="0.5"
                value={newTdsRate}
                onChange={(e) => setNewTdsRate(e.target.value)}
                className={`${INPUT_CLS} w-full font-mono tabular-nums`}
              />
            </div>
            <button
              type="button"
              onClick={handleAddTdsOption}
              data-testid="add-tds-option-btn"
              className="h-9 inline-flex items-center gap-1.5 px-3.5 text-xs font-medium text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Rule
            </button>
          </div>
          </div>
        </div>

        {/* 3. Compliance Filing Checklist */}
        <div className={compact ? 'space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800/80' : 'pt-6 space-y-4'}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Compliance Checklist
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Turn individual statutory filings on or off, adjust frequency, or add custom reminders.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleToggleAllComplianceItems(true)}
                className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Enable All
              </button>
              <button
                type="button"
                onClick={() => handleToggleAllComplianceItems(false)}
                className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Disable All
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {draft.complianceItems.map((item) => (
              <div
                key={item.id}
                className={`p-3 rounded-xl border transition-colors flex items-center gap-3 ${
                  item.enabled
                    ? 'border-slate-200 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-800/35'
                    : 'border-slate-200/60 dark:border-slate-800 bg-white dark:bg-slate-900 opacity-70'
                }`}
              >
                <div className="flex-1 min-w-0 space-y-1.5">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {item.label}
                  </p>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <select
                      value={item.frequency}
                      onChange={(e) =>
                        handleUpdateCheckItem(item.id, {
                          frequency: e.target.value as ComplianceFrequency,
                        })
                      }
                      aria-label={`Frequency for ${item.label}`}
                      className="h-6 px-1.5 text-[11px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                    >
                      {FREQUENCIES.map((freq) => (
                        <option key={freq} value={freq}>
                          {freq}
                        </option>
                      ))}
                    </select>
                    <span>Due day</span>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={item.dueDay}
                      onChange={(e) =>
                        handleUpdateCheckItem(item.id, {
                          dueDay: Math.max(
                            1,
                            Math.min(31, Math.round(Number(e.target.value) || 1))
                          ),
                        })
                      }
                      aria-label={`Due day for ${item.label}`}
                      className="w-12 h-6 px-1.5 text-[11px] font-mono text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                    />
                  </div>
                </div>
                <ToggleSwitch
                  checked={item.enabled}
                  onChange={(next) =>
                    handleUpdateCheckItem(item.id, { enabled: next })
                  }
                  label={`Toggle ${item.label}`}
                />
                <button
                  type="button"
                  onClick={() => handleRemoveCheckItem(item.id)}
                  aria-label={`Remove ${item.label}`}
                  className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-md shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-end gap-2.5 pt-1">
            <div className="flex-1 min-w-[200px]">
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                New Compliance Filing
              </label>
              <input
                type="text"
                value={newItemLabel}
                onChange={(e) => setNewItemLabel(e.target.value)}
                placeholder="e.g. ROC Annual Return (MGT-7)"
                className={`${INPUT_CLS} w-full`}
              />
            </div>
            <div className="w-32">
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Frequency
              </label>
              <select
                value={newItemFreq}
                onChange={(e) =>
                  setNewItemFreq(e.target.value as ComplianceFrequency)
                }
                className={`${INPUT_CLS} w-full`}
              >
                {FREQUENCIES.map((freq) => (
                  <option key={freq} value={freq}>
                    {freq}
                  </option>
                ))}
              </select>
            </div>
            <div className="w-24">
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Due Day
              </label>
              <input
                type="number"
                min={1}
                max={31}
                value={newItemDueDay}
                onChange={(e) => setNewItemDueDay(e.target.value)}
                className={`${INPUT_CLS} w-full font-mono tabular-nums`}
              />
            </div>
            <button
              type="button"
              onClick={handleAddCheckItem}
              className="h-9 inline-flex items-center gap-1.5 px-3.5 text-xs font-medium text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Filing
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
