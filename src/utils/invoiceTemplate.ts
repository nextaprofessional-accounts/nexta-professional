import {
  ClientInvoice,
  InvoiceLogoSize,
  InvoiceTemplate,
  InvoiceTemplateLayout,
} from '../types';
import { addDaysIsoDate, currentMonthKey, todayIsoDate } from './seedDetection';

export const INVOICE_TEMPLATE_LIMITS = {
  logoDataUrl: 160000,
  companyName: 120,
  tagline: 140,
  address: 260,
  cityStatePin: 120,
  phone: 40,
  email: 120,
  website: 120,
  gstin: 32,
  pan: 24,
  stateCode: 40,
  placeOfSupply: 80,
  invoiceTitle: 60,
  invoicePrefix: 12,
  sacCode: 16,
  bankBeneficiary: 120,
  bankName: 140,
  bankAccountNumber: 40,
  bankIfsc: 24,
  upiId: 80,
  paymentTerms: 420,
  footerNote: 240,
  signatoryName: 100,
  signatoryTitle: 100,
} as const;

export const INVOICE_ACCENT_PRESETS: ReadonlyArray<{
  label: string;
  hex: string;
}> = [
  { label: 'Executive Blue', hex: '#1D4ED8' },
  { label: 'Slate Ink', hex: '#0F172A' },
  { label: 'Audit Emerald', hex: '#047857' },
  { label: 'Advisory Teal', hex: '#0F766E' },
  { label: 'Chartered Indigo', hex: '#4338CA' },
  { label: 'Classic Burgundy', hex: '#9F1239' },
];

const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;
const PREFIX_CLEAN_REGEX = /[^A-Za-z0-9]/g;
const SAFE_DATA_IMAGE_REGEX =
  /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_HTTPS_URL_REGEX = /^https:\/\/[^\s"'<>]+$/i;

export function createDefaultInvoiceTemplate(
  managerId = 'local'
): InvoiceTemplate {
  const safeMgr = managerId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'local';
  return {
    id: `inv_tpl_${safeMgr.slice(0, 16)}`,
    managerId: safeMgr,
    layout: 'classic',
    accentColor: '#1D4ED8',
    logoDataUrl: '',
    logoSize: 'md',
    companyName: 'Nexta Professional',
    tagline: 'Chartered Accountants & Corporate Advisory',
    address: '',
    cityStatePin: '',
    phone: '',
    email: '',
    website: '',
    gstin: '',
    pan: '',
    stateCode: '',
    placeOfSupply: '',
    invoiceTitle: 'GST Tax Invoice',
    invoicePrefix: 'NXT',
    sacCode: '998221',
    bankBeneficiary: 'Nexta Professional',
    bankName: '',
    bankAccountNumber: '',
    bankIfsc: '',
    upiId: '',
    paymentTerms:
      'Payment is due within 15 days from invoice date. Please quote the invoice number in NEFT/RTGS remarks and share Form 16A after quarterly TDS filing.',
    footerNote: 'This is a computer-generated GST tax invoice.',
    signatoryName: 'Authorized Signatory',
    signatoryTitle: 'Partner / Practice Head',
    showLogo: true,
    showGstinPan: true,
    showBankDetails: true,
    showHoursColumn: false,
    showTdsBreakdown: true,
    showSignatory: true,
  };
}

export function isValidHexColor(value: string): boolean {
  return typeof value === 'string' && HEX_COLOR_REGEX.test(value.trim());
}

/**
 * Validates that a logo source is either empty, an HTTPS URL, or a safe raster
 * image data URI (PNG/JPEG/WebP) within the Firestore size budget.
 * Blocks `javascript:`, `data:text/html`, and unsanitized inline SVG URIs.
 */
export function isValidLogoSource(src: string): boolean {
  if (!src) return true;
  if (typeof src !== 'string') return false;
  const trimmed = src.trim();
  if (trimmed.length === 0) return true;
  if (trimmed.length > INVOICE_TEMPLATE_LIMITS.logoDataUrl) return false;
  return SAFE_DATA_IMAGE_REGEX.test(trimmed) || SAFE_HTTPS_URL_REGEX.test(trimmed);
}

function clampString(val: unknown, max: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback.slice(0, max);
  return val.trim().slice(0, max);
}

function normalizeLayout(val: unknown): InvoiceTemplateLayout {
  if (val === 'classic' || val === 'modern' || val === 'minimal') return val;
  return 'classic';
}

function normalizeLogoSize(val: unknown): InvoiceLogoSize {
  if (val === 'sm' || val === 'md' || val === 'lg') return val;
  return 'md';
}

export function normalizeInvoicePrefix(raw: unknown): string {
  const cleaned =
    typeof raw === 'string'
      ? raw.replace(PREFIX_CLEAN_REGEX, '').toUpperCase().slice(0, INVOICE_TEMPLATE_LIMITS.invoicePrefix)
      : '';
  return cleaned.length >= 2 ? cleaned : 'NXT';
}

/**
 * Sanitizes and clamps every field of an InvoiceTemplate to guarantee 100%
 * synchronicity with `firebase-blueprint.json` and `firestore.rules`.
 */
export function sanitizeInvoiceTemplate(
  input: Partial<InvoiceTemplate>,
  managerId = 'local'
): InvoiceTemplate {
  const base = createDefaultInvoiceTemplate(managerId);
  const rawLogo = typeof input.logoDataUrl === 'string' ? input.logoDataUrl.trim() : base.logoDataUrl;
  const safeLogo = isValidLogoSource(rawLogo) ? rawLogo : '';
  const rawAccent = typeof input.accentColor === 'string' ? input.accentColor.trim() : base.accentColor;
  const safeAccent = isValidHexColor(rawAccent) ? rawAccent.toUpperCase() : base.accentColor;
  const companyName = clampString(input.companyName, INVOICE_TEMPLATE_LIMITS.companyName) || base.companyName;

  return {
    id:
      typeof input.id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(input.id)
        ? input.id
        : base.id,
    managerId: base.managerId,
    layout: normalizeLayout(input.layout),
    accentColor: safeAccent,
    logoDataUrl: safeLogo,
    logoSize: normalizeLogoSize(input.logoSize),
    companyName,
    tagline: clampString(input.tagline, INVOICE_TEMPLATE_LIMITS.tagline),
    address: clampString(input.address, INVOICE_TEMPLATE_LIMITS.address),
    cityStatePin: clampString(input.cityStatePin, INVOICE_TEMPLATE_LIMITS.cityStatePin),
    phone: clampString(input.phone, INVOICE_TEMPLATE_LIMITS.phone),
    email: clampString(input.email, INVOICE_TEMPLATE_LIMITS.email),
    website: clampString(input.website, INVOICE_TEMPLATE_LIMITS.website),
    gstin: clampString(input.gstin, INVOICE_TEMPLATE_LIMITS.gstin).toUpperCase(),
    pan: clampString(input.pan, INVOICE_TEMPLATE_LIMITS.pan).toUpperCase(),
    stateCode: clampString(input.stateCode, INVOICE_TEMPLATE_LIMITS.stateCode),
    placeOfSupply: clampString(input.placeOfSupply, INVOICE_TEMPLATE_LIMITS.placeOfSupply),
    invoiceTitle:
      clampString(input.invoiceTitle, INVOICE_TEMPLATE_LIMITS.invoiceTitle) ||
      base.invoiceTitle,
    invoicePrefix: normalizeInvoicePrefix(input.invoicePrefix),
    sacCode: clampString(input.sacCode, INVOICE_TEMPLATE_LIMITS.sacCode) || base.sacCode,
    bankBeneficiary: clampString(input.bankBeneficiary, INVOICE_TEMPLATE_LIMITS.bankBeneficiary),
    bankName: clampString(input.bankName, INVOICE_TEMPLATE_LIMITS.bankName),
    bankAccountNumber: clampString(input.bankAccountNumber, INVOICE_TEMPLATE_LIMITS.bankAccountNumber),
    bankIfsc: clampString(input.bankIfsc, INVOICE_TEMPLATE_LIMITS.bankIfsc).toUpperCase(),
    upiId: clampString(input.upiId, INVOICE_TEMPLATE_LIMITS.upiId),
    paymentTerms: clampString(input.paymentTerms, INVOICE_TEMPLATE_LIMITS.paymentTerms),
    footerNote: clampString(input.footerNote, INVOICE_TEMPLATE_LIMITS.footerNote),
    signatoryName: clampString(input.signatoryName, INVOICE_TEMPLATE_LIMITS.signatoryName),
    signatoryTitle: clampString(input.signatoryTitle, INVOICE_TEMPLATE_LIMITS.signatoryTitle),
    showLogo: typeof input.showLogo === 'boolean' ? input.showLogo : base.showLogo,
    showGstinPan:
      typeof input.showGstinPan === 'boolean' ? input.showGstinPan : base.showGstinPan,
    showBankDetails:
      typeof input.showBankDetails === 'boolean'
        ? input.showBankDetails
        : base.showBankDetails,
    showHoursColumn:
      typeof input.showHoursColumn === 'boolean'
        ? input.showHoursColumn
        : base.showHoursColumn,
    showTdsBreakdown:
      typeof input.showTdsBreakdown === 'boolean'
        ? input.showTdsBreakdown
        : base.showTdsBreakdown,
    showSignatory:
      typeof input.showSignatory === 'boolean' ? input.showSignatory : base.showSignatory,
  };
}

/**
 * Formats an invoice number using the firm's configured prefix (e.g. NXT-2026-001).
 */
export function formatInvoiceNumber(
  prefix: string,
  year: string,
  sequenceNumber: number
): string {
  const safePrefix = normalizeInvoicePrefix(prefix);
  const safeYear = /^\d{4}$/.test(year) ? year : String(new Date().getFullYear());
  const seq = Math.max(1, Math.floor(sequenceNumber));
  return `${safePrefix}-${safeYear}-${String(seq).padStart(3, '0')}`;
}

/**
 * Generates a clearly marked preview invoice object strictly for the Template
 * Designer canvas when the workspace does not yet have any real client invoices.
 */
export function buildTemplatePreviewInvoice(
  template: InvoiceTemplate,
  monthKey = currentMonthKey()
): ClientInvoice {
  const issue = todayIsoDate();
  const due = addDaysIsoDate(issue, 15);
  const year = monthKey.slice(0, 4);
  return {
    id: 'preview_template_only',
    invoiceNumber: formatInvoiceNumber(template.invoicePrefix, year, 1),
    clientId: 'preview_client',
    clientName: 'Client Company Name Pvt Ltd',
    billingMonth: monthKey,
    workScope: 'Monthly Statutory Accounting, GST Filing & Advisory Retainer',
    billableHours: 24,
    subtotal: 60000,
    gstRatePct: 18,
    gstAmount: 10800,
    tdsRatePct: 10,
    tdsAmount: 6000,
    totalAmount: 70800,
    netReceivable: 64800,
    status: 'sent',
    issueDate: issue,
    dueDate: due,
    paidDate: '',
    managerId: template.managerId,
  };
}
