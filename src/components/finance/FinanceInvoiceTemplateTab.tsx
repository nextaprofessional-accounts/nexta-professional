import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Check,
  ImagePlus,
  Landmark,
  LayoutTemplate,
  Printer,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  ClientInvoice,
  ClientSite,
  ComplianceConfig,
  InvoiceLogoSize,
  InvoiceTemplate,
  InvoiceTemplateLayout,
} from '../../types';
import {
  buildTemplatePreviewInvoice,
  INVOICE_ACCENT_PRESETS,
  INVOICE_TEMPLATE_LIMITS,
  isValidHexColor,
  isValidLogoSource,
} from '../../utils/invoiceTemplate';
import { InvoiceDocumentPreview } from './InvoiceDocumentPreview';

interface FinanceInvoiceTemplateTabProps {
  template: InvoiceTemplate;
  complianceConfig?: ComplianceConfig;
  invoices: ClientInvoice[];
  clients: ClientSite[];
  monthKey: string;
  onSaveTemplate: (draft: Partial<InvoiceTemplate>) => Promise<void>;
  onResetTemplate: () => Promise<void>;
}

type EditorSection = 'brand' | 'company' | 'bank' | 'layout';

const LAYOUT_OPTIONS: Array<{
  id: InvoiceTemplateLayout;
  title: string;
  subtitle: string;
}> = [
  {
    id: 'classic',
    title: 'Classic Letterhead',
    subtitle: 'Top accent rule with formal CA practice letterhead',
  },
  {
    id: 'modern',
    title: 'Modern Banded',
    subtitle: 'Full-color header band with high-contrast total box',
  },
  {
    id: 'minimal',
    title: 'Minimal Executive',
    subtitle: 'Airy stacked branding with clean editorial hairlines',
  },
];

const LOGO_SIZE_OPTIONS: Array<{ id: InvoiceLogoSize; label: string }> = [
  { id: 'sm', label: 'Compact' },
  { id: 'md', label: 'Standard' },
  { id: 'lg', label: 'Large' },
];

/**
 * Resizes and compresses an uploaded logo file onto an offscreen canvas so it
 * stays crisp at retina resolution while remaining compact (< 140 KB) for fast
 * Firestore sync and instant PDF printing.
 */
async function compressLogoFileToDataUrl(file: File): Promise<string> {
  const MAX_WIDTH = 360;
  const MAX_HEIGHT = 140;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(new Error('Unable to read image file. Try a PNG, JPG, or WebP logo.'));
      el.src = objectUrl;
    });

    const naturalW = img.naturalWidth || img.width || 240;
    const naturalH = img.naturalHeight || img.height || 100;
    const scale = Math.min(1, MAX_WIDTH / naturalW, MAX_HEIGHT / naturalH);
    const targetW = Math.max(1, Math.round(naturalW * scale));
    const targetH = Math.max(1, Math.round(naturalH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas image processing is unavailable in this browser.');
    }
    ctx.clearRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Prefer lossless PNG for crisp transparent logos; fall back to WebP/JPEG if large
    let dataUrl = canvas.toDataURL('image/png');
    if (dataUrl.length > INVOICE_TEMPLATE_LIMITS.logoDataUrl) {
      dataUrl = canvas.toDataURL('image/webp', 0.88);
    }
    if (dataUrl.length > INVOICE_TEMPLATE_LIMITS.logoDataUrl) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.84);
    }
    if (!isValidLogoSource(dataUrl)) {
      throw new Error(
        'Logo image is too large even after compression. Use a simpler PNG or JPG logo.'
      );
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function FinanceInvoiceTemplateTab({
  template,
  complianceConfig,
  invoices,
  clients,
  monthKey,
  onSaveTemplate,
  onResetTemplate,
}: FinanceInvoiceTemplateTabProps) {
  const [draft, setDraft] = useState<InvoiceTemplate>(template);
  const [activeSection, setActiveSection] = useState<EditorSection>('brand');
  const [previewInvoiceId, setPreviewInvoiceId] = useState<string>('sample');
  const [logoUrlInput, setLogoUrlInput] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [customHexDraft, setCustomHexDraft] = useState(template.accentColor);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync draft when saved template updates from Firestore
  useEffect(() => {
    setDraft(template);
    setCustomHexDraft(template.accentColor);
  }, [template]);

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(template),
    [draft, template]
  );

  const previewInvoice = useMemo(() => {
    if (previewInvoiceId !== 'sample') {
      const found = invoices.find((inv) => inv.id === previewInvoiceId);
      if (found) return found;
    }
    return buildTemplatePreviewInvoice(draft, monthKey);
  }, [previewInvoiceId, invoices, draft, monthKey]);

  const previewClient = useMemo(
    () => clients.find((c) => c.id === previewInvoice.clientId),
    [clients, previewInvoice.clientId]
  );

  const updateField = <K extends keyof InvoiceTemplate>(
    key: K,
    value: InvoiceTemplate[K]
  ) => {
    setSavedFeedback(false);
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleLogoFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError('');

    if (file.size > 5 * 1024 * 1024) {
      setUploadError('Please choose a logo image smaller than 5 MB.');
      return;
    }
    if (!file.type.startsWith('image/')) {
      setUploadError('Unsupported file format. Upload a PNG, JPG, WebP, or SVG logo.');
      return;
    }

    try {
      const dataUrl = await compressLogoFileToDataUrl(file);
      updateField('logoDataUrl', dataUrl);
      updateField('showLogo', true);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Failed to process logo file.'
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleApplyLogoUrl = () => {
    const trimmed = logoUrlInput.trim();
    setUploadError('');
    if (!trimmed) return;
    if (!isValidLogoSource(trimmed)) {
      setUploadError('Enter a valid HTTPS image URL (e.g., https://yourdomain.com/logo.png).');
      return;
    }
    updateField('logoDataUrl', trimmed);
    updateField('showLogo', true);
    setLogoUrlInput('');
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveTemplate(draft);
      setSavedFeedback(true);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    try {
      await onResetTemplate();
      setUploadError('');
      setSavedFeedback(false);
    } finally {
      setSaving(false);
    }
  };

  const sections: Array<{
    id: EditorSection;
    label: string;
    icon: typeof ImagePlus;
  }> = [
    { id: 'brand', label: 'Brand & Logo', icon: ImagePlus },
    { id: 'company', label: 'Company & Tax', icon: Building2 },
    { id: 'bank', label: 'Bank & Terms', icon: Landmark },
    { id: 'layout', label: 'Layout & Fields', icon: SlidersHorizontal },
  ];

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_3px_rgba(15,23,42,0.03)] rounded-2xl px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 print:hidden">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Invoice Template &amp; Firm Branding Designer
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Upload your logo, configure GST/PAN &amp; bank settlement details, and customize the layout applied to all invoices and PDF prints.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {savedFeedback && !hasUnsavedChanges && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 mr-1">
              <Check className="w-3.5 h-3.5" />
              Template saved
            </span>
          )}
          {hasUnsavedChanges && (
            <span className="text-xs font-medium text-amber-700 dark:text-amber-400 mr-1">
              Unsaved changes
            </span>
          )}
          <button
            type="button"
            onClick={handleReset}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            data-testid="save-invoice-template-btn"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shadow-xs"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Template'}
          </button>
        </div>
      </div>

      {/* Main Two-Column Studio: Left Customizer (5 cols) + Right Live A4 Preview (7 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT: Structured Editor Panel */}
        <section
          aria-label="Invoice template settings"
          className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_3px_rgba(15,23,42,0.03)] rounded-2xl overflow-hidden print:hidden"
        >
          {/* Section Switcher */}
          <div
            role="tablist"
            aria-label="Template customization sections"
            className="grid grid-cols-2 sm:grid-cols-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/55 p-1.5 gap-1"
          >
            {sections.map((sec) => {
              const Icon = sec.icon;
              const active = activeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveSection(sec.id)}
                  className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-xl transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs border border-slate-200/80 dark:border-slate-800'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/60'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{sec.label}</span>
                </button>
              );
            })}
          </div>

          {/* Section Body */}
          <div className="p-6 space-y-5">
            {/* TAB 1: BRAND & LOGO */}
            {activeSection === 'brand' && (
              <>
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Company Logo
                    </label>
                    {draft.logoDataUrl && (
                      <button
                        type="button"
                        onClick={() => updateField('logoDataUrl', '')}
                        className="inline-flex items-center gap-1 text-xs font-medium text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove Logo
                      </button>
                    )}
                  </div>

                  {/* Upload Box */}
                  <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-4 bg-slate-50/50 dark:bg-slate-800/40 space-y-3">
                    <div className="flex items-center gap-4">
                      <div className="w-16 h-14 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center overflow-hidden shrink-0 p-1.5">
                        {draft.logoDataUrl ? (
                          <img
                            src={draft.logoDataUrl}
                            alt="Uploaded firm logo preview"
                            className="max-w-full max-h-full object-contain"
                          />
                        ) : (
                          <ImagePlus className="w-5 h-5 text-slate-400 dark:text-slate-500" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                          {draft.logoDataUrl
                            ? 'Custom logo active (replaces built-in Nexta letterhead)'
                            : 'Official Nexta Professional letterhead & logo active'}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Upload your own PNG, JPG, or WebP anytime to override the default Nexta emblem.
                        </p>
                        <div className="pt-0.5">
                          <input
                            ref={fileInputRef}
                            id="invoice-logo-upload"
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/svg+xml"
                            onChange={handleLogoFileChange}
                            className="sr-only"
                          />
                          <label
                            htmlFor="invoice-logo-upload"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/70 cursor-pointer transition-colors"
                          >
                            <ImagePlus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                            {draft.logoDataUrl ? 'Replace Logo' : 'Upload Logo File'}
                          </label>
                        </div>
                      </div>
                    </div>

                    {/* Optional HTTPS URL */}
                    <div className="pt-2 border-t border-slate-200/70 flex items-center gap-2">
                      <input
                        type="url"
                        value={logoUrlInput}
                        onChange={(e) => setLogoUrlInput(e.target.value)}
                        placeholder="Or paste HTTPS logo URL..."
                        aria-label="HTTPS logo URL"
                        className="flex-1 h-9 px-3 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:border-blue-500"
                      />
                      <button
                        type="button"
                        onClick={handleApplyLogoUrl}
                        className="h-9 px-3 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/70 whitespace-nowrap"
                      >
                        Use URL
                      </button>
                    </div>
                  </div>

                  {uploadError && (
                    <p className="text-xs text-red-600 dark:text-red-400 font-medium">
                      {uploadError}
                    </p>
                  )}

                  {/* Logo Size */}
                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Logo Size on Invoice
                    </span>
                    <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                      {LOGO_SIZE_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateField('logoSize', opt.id)}
                          className={`py-1.5 text-xs font-medium rounded-lg transition-colors ${
                            draft.logoSize === opt.id
                              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Accent Color Swatches */}
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="invoice-accent-hex"
                      className="text-xs font-semibold text-slate-900 dark:text-slate-100"
                    >
                      Brand Accent Color
                    </label>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {draft.accentColor}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {INVOICE_ACCENT_PRESETS.map((preset) => {
                      const selected =
                        draft.accentColor.toUpperCase() ===
                        preset.hex.toUpperCase();
                      return (
                        <button
                          key={preset.hex}
                          type="button"
                          onClick={() => {
                            updateField('accentColor', preset.hex);
                            setCustomHexDraft(preset.hex);
                          }}
                          title={preset.label}
                          aria-label={`Select ${preset.label} accent (${preset.hex})`}
                          className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-transform ${
                            selected
                              ? 'ring-2 ring-offset-2 ring-slate-900 border-transparent scale-105'
                              : 'border-slate-200 dark:border-slate-800 hover:scale-105'
                          }`}
                          style={{ backgroundColor: preset.hex }}
                        >
                          {selected && (
                            <Check className="w-4 h-4 text-white" />
                          )}
                        </button>
                      );
                    })}
                    <div className="flex items-center gap-1.5 ml-auto">
                      <input
                        type="color"
                        aria-label="Pick custom accent color"
                        value={
                          isValidHexColor(draft.accentColor)
                            ? draft.accentColor
                            : '#1D4ED8'
                        }
                        onChange={(e) => {
                          const hex = e.target.value.toUpperCase();
                          setCustomHexDraft(hex);
                          updateField('accentColor', hex);
                        }}
                        className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-0.5 cursor-pointer"
                      />
                      <input
                        id="invoice-accent-hex"
                        type="text"
                        value={customHexDraft}
                        onChange={(e) => {
                          const next = e.target.value.toUpperCase().slice(0, 7);
                          setCustomHexDraft(next);
                          if (isValidHexColor(next)) {
                            updateField('accentColor', next);
                          }
                        }}
                        maxLength={7}
                        className="w-24 h-8 px-2.5 text-xs font-mono bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>
                </div>

                {/* Invoice Heading & Numbering */}
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="tpl-invoice-title"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Document Title
                    </label>
                    <input
                      id="tpl-invoice-title"
                      type="text"
                      value={draft.invoiceTitle}
                      onChange={(e) =>
                        updateField('invoiceTitle', e.target.value)
                      }
                      maxLength={INVOICE_TEMPLATE_LIMITS.invoiceTitle}
                      placeholder="GST Tax Invoice"
                      className="w-full h-9 px-3 text-xs bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="tpl-invoice-prefix"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Number Prefix
                    </label>
                    <input
                      id="tpl-invoice-prefix"
                      type="text"
                      value={draft.invoicePrefix}
                      onChange={(e) =>
                        updateField(
                          'invoicePrefix',
                          e.target.value.toUpperCase()
                        )
                      }
                      maxLength={INVOICE_TEMPLATE_LIMITS.invoicePrefix}
                      placeholder="NXT"
                      className="w-full h-9 px-3 text-xs font-mono uppercase bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              </>
            )}

            {/* TAB 2: COMPANY & TAX DETAILS */}
            {activeSection === 'company' && (
              <div className="space-y-3.5">
                <div>
                  <label
                    htmlFor="tpl-company-name"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Company / Firm Name
                  </label>
                  <input
                    id="tpl-company-name"
                    type="text"
                    value={draft.companyName}
                    onChange={(e) => updateField('companyName', e.target.value)}
                    maxLength={INVOICE_TEMPLATE_LIMITS.companyName}
                    placeholder="e.g., Nexta Professional LLP"
                    className="w-full h-9 px-3 text-xs bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="tpl-tagline"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Practice Tagline / Subtitle
                  </label>
                  <input
                    id="tpl-tagline"
                    type="text"
                    value={draft.tagline}
                    onChange={(e) => updateField('tagline', e.target.value)}
                    maxLength={INVOICE_TEMPLATE_LIMITS.tagline}
                    placeholder="Chartered Accountants & Corporate Advisory"
                    className="w-full h-9 px-3 text-xs bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="tpl-address"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Registered Office Address
                  </label>
                  <textarea
                    id="tpl-address"
                    rows={2}
                    value={draft.address}
                    onChange={(e) => updateField('address', e.target.value)}
                    maxLength={INVOICE_TEMPLATE_LIMITS.address}
                    placeholder="Suite / Floor, Building Name, Street Road"
                    className="w-full px-3 py-2 text-xs bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-blue-500 resize-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="tpl-city-pin"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      City, State &amp; PIN
                    </label>
                    <input
                      id="tpl-city-pin"
                      type="text"
                      value={draft.cityStatePin}
                      onChange={(e) =>
                        updateField('cityStatePin', e.target.value)
                      }
                      maxLength={INVOICE_TEMPLATE_LIMITS.cityStatePin}
                      placeholder="Bengaluru, Karnataka 560001"
                      className="w-full h-9 px-3 text-xs bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="tpl-phone"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Phone Number
                    </label>
                    <input
                      id="tpl-phone"
                      type="text"
                      value={draft.phone}
                      onChange={(e) => updateField('phone', e.target.value)}
                      maxLength={INVOICE_TEMPLATE_LIMITS.phone}
                      placeholder="+91 98765 43210"
                      className="w-full h-9 px-3 text-xs bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="tpl-email"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Billing Email
                    </label>
                    <input
                      id="tpl-email"
                      type="email"
                      value={draft.email}
                      onChange={(e) => updateField('email', e.target.value)}
                      maxLength={INVOICE_TEMPLATE_LIMITS.email}
                      placeholder="billing@yourfirm.com"
                      className="w-full h-9 px-3 text-xs bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="tpl-website"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Website
                    </label>
                    <input
                      id="tpl-website"
                      type="text"
                      value={draft.website}
                      onChange={(e) => updateField('website', e.target.value)}
                      maxLength={INVOICE_TEMPLATE_LIMITS.website}
                      placeholder="www.yourfirm.com"
                      className="w-full h-9 px-3 text-xs bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="tpl-gstin"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      GSTIN
                    </label>
                    <input
                      id="tpl-gstin"
                      type="text"
                      value={draft.gstin}
                      onChange={(e) =>
                        updateField('gstin', e.target.value.toUpperCase())
                      }
                      maxLength={INVOICE_TEMPLATE_LIMITS.gstin}
                      placeholder="29AABCN8421K1Z5"
                      className="w-full h-9 px-3 text-xs font-mono uppercase bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="tpl-pan"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      PAN
                    </label>
                    <input
                      id="tpl-pan"
                      type="text"
                      value={draft.pan}
                      onChange={(e) =>
                        updateField('pan', e.target.value.toUpperCase())
                      }
                      maxLength={INVOICE_TEMPLATE_LIMITS.pan}
                      placeholder="AABCN8421K"
                      className="w-full h-9 px-3 text-xs font-mono uppercase bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="tpl-state-code"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      State &amp; Code
                    </label>
                    <input
                      id="tpl-state-code"
                      type="text"
                      value={draft.stateCode}
                      onChange={(e) => updateField('stateCode', e.target.value)}
                      maxLength={INVOICE_TEMPLATE_LIMITS.stateCode}
                      placeholder="29 (Karnataka)"
                      className="w-full h-9 px-3 text-xs bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="tpl-sac-code"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Default SAC / HSN Code
                    </label>
                    <input
                      id="tpl-sac-code"
                      type="text"
                      value={draft.sacCode}
                      onChange={(e) => updateField('sacCode', e.target.value)}
                      maxLength={INVOICE_TEMPLATE_LIMITS.sacCode}
                      placeholder="998221"
                      className="w-full h-9 px-3 text-xs font-mono bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="tpl-place-of-supply"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Default Place of Supply
                  </label>
                  <input
                    id="tpl-place-of-supply"
                    type="text"
                    value={draft.placeOfSupply}
                    onChange={(e) =>
                      updateField('placeOfSupply', e.target.value)
                    }
                    maxLength={INVOICE_TEMPLATE_LIMITS.placeOfSupply}
                    placeholder="e.g., Karnataka (29) or Maharashtra (27)"
                    className="w-full h-9 px-3 text-xs bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            )}

            {/* TAB 3: BANK & TERMS */}
            {activeSection === 'bank' && (
              <div className="space-y-3.5">
                <div>
                  <label
                    htmlFor="tpl-bank-beneficiary"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Account Beneficiary Name
                  </label>
                  <input
                    id="tpl-bank-beneficiary"
                    type="text"
                    value={draft.bankBeneficiary}
                    onChange={(e) =>
                      updateField('bankBeneficiary', e.target.value)
                    }
                    maxLength={INVOICE_TEMPLATE_LIMITS.bankBeneficiary}
                    placeholder="Nexta Professional LLP"
                    className="w-full h-9 px-3 text-xs bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="tpl-bank-name"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Bank Name &amp; Branch
                  </label>
                  <input
                    id="tpl-bank-name"
                    type="text"
                    value={draft.bankName}
                    onChange={(e) => updateField('bankName', e.target.value)}
                    maxLength={INVOICE_TEMPLATE_LIMITS.bankName}
                    placeholder="e.g., HDFC Bank Ltd., MG Road Branch"
                    className="w-full h-9 px-3 text-xs bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="tpl-bank-acc"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Account Number
                    </label>
                    <input
                      id="tpl-bank-acc"
                      type="text"
                      value={draft.bankAccountNumber}
                      onChange={(e) =>
                        updateField('bankAccountNumber', e.target.value)
                      }
                      maxLength={INVOICE_TEMPLATE_LIMITS.bankAccountNumber}
                      placeholder="50200041984821"
                      className="w-full h-9 px-3 text-xs font-mono bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="tpl-bank-ifsc"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      IFSC / SWIFT Code
                    </label>
                    <input
                      id="tpl-bank-ifsc"
                      type="text"
                      value={draft.bankIfsc}
                      onChange={(e) =>
                        updateField('bankIfsc', e.target.value.toUpperCase())
                      }
                      maxLength={INVOICE_TEMPLATE_LIMITS.bankIfsc}
                      placeholder="HDFC0000009"
                      className="w-full h-9 px-3 text-xs font-mono uppercase bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="tpl-upi-id"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    UPI ID (Optional)
                  </label>
                  <input
                    id="tpl-upi-id"
                    type="text"
                    value={draft.upiId}
                    onChange={(e) => updateField('upiId', e.target.value)}
                    maxLength={INVOICE_TEMPLATE_LIMITS.upiId}
                    placeholder="payments@yourfirm"
                    className="w-full h-9 px-3 text-xs font-mono bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
                  <div>
                    <label
                      htmlFor="tpl-payment-terms"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Payment Terms &amp; Notes
                    </label>
                    <textarea
                      id="tpl-payment-terms"
                      rows={3}
                      value={draft.paymentTerms}
                      onChange={(e) =>
                        updateField('paymentTerms', e.target.value)
                      }
                      maxLength={INVOICE_TEMPLATE_LIMITS.paymentTerms}
                      className="w-full px-3 py-2 text-xs bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-blue-500 resize-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="tpl-signatory-name"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Authorized Signatory Name
                      </label>
                      <input
                        id="tpl-signatory-name"
                        type="text"
                        value={draft.signatoryName}
                        onChange={(e) =>
                          updateField('signatoryName', e.target.value)
                        }
                        maxLength={INVOICE_TEMPLATE_LIMITS.signatoryName}
                        placeholder="CA Rajesh Sharma"
                        className="w-full h-9 px-3 text-xs bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="tpl-signatory-title"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Signatory Designation
                      </label>
                      <input
                        id="tpl-signatory-title"
                        type="text"
                        value={draft.signatoryTitle}
                        onChange={(e) =>
                          updateField('signatoryTitle', e.target.value)
                        }
                        maxLength={INVOICE_TEMPLATE_LIMITS.signatoryTitle}
                        placeholder="Managing Partner"
                        className="w-full h-9 px-3 text-xs bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="tpl-footer-note"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Footer Disclaimer
                    </label>
                    <input
                      id="tpl-footer-note"
                      type="text"
                      value={draft.footerNote}
                      onChange={(e) =>
                        updateField('footerNote', e.target.value)
                      }
                      maxLength={INVOICE_TEMPLATE_LIMITS.footerNote}
                      placeholder="This is a computer-generated GST tax invoice."
                      className="w-full h-9 px-3 text-xs bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: LAYOUT & VISIBLE SECTIONS */}
            {activeSection === 'layout' && (
              <div className="space-y-5">
                <div className="space-y-2.5">
                  <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Invoice Layout Style
                  </span>
                  <div className="space-y-2">
                    {LAYOUT_OPTIONS.map((opt) => {
                      const active = draft.layout === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateField('layout', opt.id)}
                          className={`w-full text-left px-4 py-3 rounded-xl border transition-colors flex items-center justify-between gap-3 ${
                            active
                              ? 'border-blue-600 bg-blue-50/40'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {opt.title}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {opt.subtitle}
                            </p>
                          </div>
                          <LayoutTemplate
                            className={`w-4 h-4 shrink-0 ${
                              active ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400 dark:text-slate-500'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80 space-y-2.5">
                  <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Visible Sections on Invoice
                  </span>
                  {(
                    [
                      {
                        key: 'showLogo',
                        label: 'Show Nexta Letterhead Logo / Custom Logo',
                        desc: 'Uses the built-in Nexta Professional emblem by default, or your uploaded logo',
                      },
                      {
                        key: 'showGstinPan',
                        label: 'Show GSTIN, PAN & State Code',
                        desc: 'Print tax registration identifiers under firm address',
                      },
                      {
                        key: 'showHoursColumn',
                        label: 'Optional: Show Hours & Hourly Rate Columns',
                        desc: 'Keep unchecked for clean fixed-fee billing without hours consumed',
                      },
                      {
                        key: 'showTdsBreakdown',
                        label: 'Show TDS Deduction Summary',
                        desc: 'Display configured TDS deduction and net receivable below gross total',
                      },
                      {
                        key: 'showBankDetails',
                        label: 'Show Bank / NEFT / UPI Settlement Block',
                        desc: 'Include beneficiary bank account details on the invoice',
                      },
                      {
                        key: 'showSignatory',
                        label: 'Show Authorized Signatory Block',
                        desc: 'Include partner signature line at the bottom right',
                      },
                    ] as const
                  ).map((item) => (
                    <label
                      key={item.key}
                      className="flex items-start justify-between gap-3 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:bg-slate-50/70 dark:hover:bg-slate-800/60 cursor-pointer transition-colors"
                    >
                      <div className="min-w-0">
                        <span className="block text-xs font-medium text-slate-900 dark:text-slate-100">
                          {item.label}
                        </span>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {item.desc}
                        </span>
                      </div>
                      <input
                        type="checkbox"
                        checked={draft[item.key]}
                        onChange={(e) => updateField(item.key, e.target.checked)}
                        className="mt-0.5 w-4 h-4 rounded border-slate-300 dark:border-slate-700 text-blue-600 dark:text-blue-400 focus:ring-blue-500 shrink-0"
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT: Live A4 Invoice Sheet Preview */}
        <section
          aria-label="Live invoice template preview"
          className="xl:col-span-7 space-y-3 xl:sticky xl:top-24"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5 print:hidden">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Live A4 Preview
              </span>
              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                ·
              </span>
              <select
                aria-label="Select invoice data for live preview"
                value={previewInvoiceId}
                onChange={(e) => setPreviewInvoiceId(e.target.value)}
                className="h-8 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg focus:outline-none focus:border-blue-500"
              >
                <option value="sample">Sample Engagement Preview</option>
                {invoices.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.invoiceNumber} · {inv.clientName}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
          </div>

          <div className="bg-slate-200/60 p-3 sm:p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 print:bg-white print:p-0 print:border-0">
            <InvoiceDocumentPreview
              invoice={previewInvoice}
              client={previewClient}
              template={draft}
              complianceConfig={complianceConfig}
              isSamplePreview={previewInvoiceId === 'sample'}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
