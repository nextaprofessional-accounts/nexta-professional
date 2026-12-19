import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ClientInvoice,
  ClientSite,
  ComplianceConfig,
  InvoiceTemplate,
  PayrollPolicy,
  StaffPayrollRecord,
} from '../types';
import { findTdsOptionByRate } from './compliance';
import { createDefaultInvoiceTemplate } from './invoiceTemplate';

export interface PayrollPdfTotals {
  staffCount: number;
  hours: number;
  regularHours: number;
  overtimeHours: number;
  base: number;
  regularSitePay: number;
  overtimePay: number;
  sitePay: number;
  allowance: number;
  bonus: number;
  gross: number;
  deductions: number;
  net: number;
}

export interface InvoiceTaxLine {
  label: string;
  amount: number;
}

export interface InvoiceTaxBreakdown {
  showGst: boolean;
  showTds: boolean;
  displayTitle: string;
  gstLines: InvoiceTaxLine[];
  showIntermediateTotal: boolean;
  intermediateTotalLabel: string;
  tdsLabel: string;
  payableLabel: string;
  payableAmount: number;
}

export interface PayrollPdfOptions {
  departmentLabel?: string;
  windowLabel?: string;
  generatedDate?: string;
}

type Rgb = [number, number, number];

type DocWithAutoTable = jsPDF & {
  lastAutoTable?: {
    finalY?: number;
  };
};

const SAFE_HEX_REGEX = /^#([0-9A-Fa-f]{6})$/;
const RASTER_DATA_URL_REGEX = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;
const INR_NUMBER_FMT = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

/**
 * Normalizes strings so jsPDF built-in Helvetica (Windows-1252 / Latin-1)
 * never renders missing-glyph boxes for Rupee symbols, em-dashes, middots, etc.
 */
export function sanitizePdfText(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const raw = String(value);
  return raw
    .replace(/\u20B9/g, 'Rs. ')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\u00B7/g, ' | ')
    .replace(/\u2192/g, '->')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, '')
    .replace(/Rs\.\s+/g, 'Rs. ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/**
 * Formats an amount using Indian numbering (lakhs/crores) with ASCII-safe "Rs." prefix.
 */
export function formatPdfCurrencyINR(amount: number): string {
  const numeric = Number.isFinite(amount) ? Math.round(amount) : 0;
  const absFormatted = INR_NUMBER_FMT.format(Math.abs(numeric));
  return numeric < 0 ? `-Rs. ${absFormatted}` : `Rs. ${absFormatted}`;
}

/**
 * Produces a clean lowercase .pdf filename safe across desktop and mobile browsers.
 */
export function sanitizePdfFilename(rawName: string): string {
  const withoutExt = rawName.trim().replace(/\.pdf$/i, '');
  const slug = withoutExt
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 96);
  return `${slug || 'nexta-document'}.pdf`;
}

export function hexToRgb(hex: string | undefined, fallback: Rgb = [29, 78, 216]): Rgb {
  if (!hex || typeof hex !== 'string') return fallback;
  const match = SAFE_HEX_REGEX.exec(hex.trim());
  if (!match) return fallback;
  const num = parseInt(match[1], 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function tintRgb(rgb: Rgb, whiteRatio: number): Rgb {
  const ratio = Math.max(0, Math.min(1, whiteRatio));
  return [
    Math.round(rgb[0] + (255 - rgb[0]) * ratio),
    Math.round(rgb[1] + (255 - rgb[1]) * ratio),
    Math.round(rgb[2] + (255 - rgb[2]) * ratio),
  ];
}

export function detectImageFormat(
  dataUrl: string | undefined
): 'PNG' | 'JPEG' | 'WEBP' | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const trimmed = dataUrl.trim();
  const match = RASTER_DATA_URL_REGEX.exec(trimmed);
  if (!match) return null;
  const subtype = match[1].toLowerCase();
  if (subtype === 'png') return 'PNG';
  if (subtype === 'webp') return 'WEBP';
  return 'JPEG';
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o > 0 ? `${TENS[t]} ${ONES[o]}` : TENS[t];
}

function threeDigitsToWords(n: number): string {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (hundreds > 0) parts.push(`${ONES[hundreds]} Hundred`);
  if (rest > 0) parts.push(twoDigitsToWords(rest));
  return parts.join(' ');
}

/**
 * Converts a rounded rupee integer into Indian numbering words (Crore / Lakh / Thousand).
 */
export function amountToWordsINR(amount: number): string {
  const rounded = Number.isFinite(amount) ? Math.round(amount) : 0;
  if (rounded === 0) return 'Rupees Zero Only';
  const negative = rounded < 0;
  let remaining = Math.abs(rounded);

  const parts: string[] = [];
  const crores = Math.floor(remaining / 10000000);
  if (crores > 0) {
    parts.push(`${crores >= 100 ? amountCoreToWords(crores) : twoDigitsToWords(crores)} Crore`);
    remaining %= 10000000;
  }
  const lakhs = Math.floor(remaining / 100000);
  if (lakhs > 0) {
    parts.push(`${twoDigitsToWords(lakhs)} Lakh`);
    remaining %= 100000;
  }
  const thousands = Math.floor(remaining / 1000);
  if (thousands > 0) {
    parts.push(`${twoDigitsToWords(thousands)} Thousand`);
    remaining %= 1000;
  }
  if (remaining > 0) {
    parts.push(threeDigitsToWords(remaining));
  }

  return `${negative ? 'Minus ' : ''}Rupees ${parts.join(' ')} Only`;
}

function amountCoreToWords(n: number): string {
  const parts: string[] = [];
  let rem = n;
  const hundreds = Math.floor(rem / 100);
  if (hundreds > 0) {
    parts.push(`${twoDigitsToWords(hundreds)} Hundred`);
    rem %= 100;
  }
  if (rem > 0) parts.push(twoDigitsToWords(rem));
  return parts.join(' ');
}

export function computePayrollPdfTotals(records: StaffPayrollRecord[]): PayrollPdfTotals {
  return records.reduce<PayrollPdfTotals>(
    (acc, r) => ({
      staffCount: acc.staffCount + 1,
      hours: acc.hours + r.totalSiteHours,
      regularHours: acc.regularHours + r.regularHours,
      overtimeHours: acc.overtimeHours + r.overtimeHours,
      base: acc.base + r.baseSalary,
      regularSitePay: acc.regularSitePay + r.regularSitePay,
      overtimePay: acc.overtimePay + r.overtimePay,
      sitePay: acc.sitePay + r.regularSitePay + r.overtimePay,
      allowance: acc.allowance + r.multiSiteAllowance,
      bonus: acc.bonus + r.performanceBonus,
      gross: acc.gross + r.grossSalary,
      deductions: acc.deductions + r.statutoryDeductions,
      net: acc.net + r.netSalary,
    }),
    {
      staffCount: 0,
      hours: 0,
      regularHours: 0,
      overtimeHours: 0,
      base: 0,
      regularSitePay: 0,
      overtimePay: 0,
      sitePay: 0,
      allowance: 0,
      bonus: 0,
      gross: 0,
      deductions: 0,
      net: 0,
    }
  );
}

export function buildPayrollStatementRows(records: StaffPayrollRecord[]): string[][] {
  return records.map((r) => [
    `${sanitizePdfText(r.staff.name)}\n${sanitizePdfText(r.staff.designation)} | ${sanitizePdfText(r.staff.department)}`,
    `${r.totalSiteHours.toFixed(1)}h\n(${r.regularHours.toFixed(1)} reg / ${r.overtimeHours.toFixed(1)} OT)`,
    `${r.performance.performanceIndex}/100\n${sanitizePdfText(r.performance.tier)} (${r.performance.bonusPct}%)`,
    formatPdfCurrencyINR(r.baseSalary),
    formatPdfCurrencyINR(r.regularSitePay + r.overtimePay),
    formatPdfCurrencyINR(r.multiSiteAllowance + r.performanceBonus),
    formatPdfCurrencyINR(r.statutoryDeductions),
    formatPdfCurrencyINR(r.netSalary),
  ]);
}

export function buildInvoiceTaxLines(
  invoice: ClientInvoice,
  template: InvoiceTemplate,
  complianceConfig?: ComplianceConfig
): InvoiceTaxBreakdown {
  const gstEnabled = complianceConfig?.gstEnabled ?? true;
  const tdsEnabled = complianceConfig?.tdsEnabled ?? true;
  const gstMode = complianceConfig?.gstMode || 'cgst_sgst';
  const showGst = gstEnabled && invoice.gstAmount > 0;
  const showTds = template.showTdsBreakdown && tdsEnabled && invoice.tdsAmount > 0;

  const displayTitle =
    !showGst && !gstEnabled && template.invoiceTitle === 'GST Tax Invoice'
      ? 'Invoice'
      : template.invoiceTitle || (showGst ? 'GST Tax Invoice' : 'Invoice');

  const gstLines: InvoiceTaxLine[] = [];
  if (showGst) {
    if (gstMode === 'igst') {
      gstLines.push({
        label: `IGST (${invoice.gstRatePct}%)`,
        amount: invoice.gstAmount,
      });
    } else {
      const halfRate = invoice.gstRatePct / 2;
      const cgstAmount = Math.round(invoice.gstAmount / 2);
      const sgstAmount = invoice.gstAmount - cgstAmount;
      gstLines.push(
        { label: `CGST (${halfRate}%)`, amount: cgstAmount },
        { label: `SGST (${halfRate}%)`, amount: sgstAmount }
      );
    }
  }

  const matchedTds = complianceConfig
    ? findTdsOptionByRate(complianceConfig, invoice.tdsRatePct)
    : undefined;
  const tdsSection = matchedTds?.section ? `Sec ${matchedTds.section}` : 'TDS';

  return {
    showGst,
    showTds,
    displayTitle: sanitizePdfText(displayTitle),
    gstLines,
    showIntermediateTotal: showGst || showTds,
    intermediateTotalLabel: showGst
      ? 'Gross Invoice Total (Incl. GST)'
      : 'Total Bill Amount',
    tdsLabel: sanitizePdfText(
      `Less: TDS Deductible (${tdsSection} - ${invoice.tdsRatePct}%)`
    ),
    payableLabel: showTds ? 'Net Cash Payable' : 'Total Amount Payable',
    payableAmount: showTds ? invoice.netReceivable : invoice.totalAmount,
  };
}

function getLastTableFinalY(doc: jsPDF, fallbackY: number): number {
  const finalY = (doc as DocWithAutoTable).lastAutoTable?.finalY;
  return typeof finalY === 'number' && Number.isFinite(finalY) ? finalY : fallbackY;
}

function drawBrandMarkOrLogo(
  doc: jsPDF,
  template: InvoiceTemplate,
  x: number,
  y: number,
  size: number,
  accent: Rgb,
  onDark = false
): number {
  if (!template.showLogo) return 0;

  const format = detectImageFormat(template.logoDataUrl);
  if (format && template.logoDataUrl) {
    try {
      if (onDark) {
        doc.setFillColor(255, 255, 255);
        doc.roundedRect(x - 1.5, y - 1.5, size + 3, size + 3, 2, 2, 'F');
      }
      doc.addImage(template.logoDataUrl, format, x, y, size, size, undefined, 'FAST');
      return size + 5;
    } catch {
      // Fallback to drawn vector monogram if an image payload cannot be decoded
    }
  }

  // Drawn vector monogram mark matching Nexta letterhead style
  if (onDark) {
    doc.setFillColor(255, 255, 255);
  } else {
    doc.setFillColor(accent[0], accent[1], accent[2]);
  }
  doc.roundedRect(x, y, size, size, 2.5, 2.5, 'F');

  const initial = (sanitizePdfText(template.companyName || 'N')[0] || 'N').toUpperCase();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(Math.max(10, Math.round(size * 1.15)));
  if (onDark) {
    doc.setTextColor(accent[0], accent[1], accent[2]);
  } else {
    doc.setTextColor(255, 255, 255);
  }
  doc.text(initial, x + size / 2, y + size / 2 + size * 0.16, { align: 'center' });
  return size + 5;
}

function addPageNumbersFooter(doc: jsPDF, leftText: string) {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(14, pageHeight - 12, pageWidth - 14, pageHeight - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(sanitizePdfText(leftText), 14, pageHeight - 7.5);
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - 14, pageHeight - 7.5, {
      align: 'right',
    });
  }
}

function defaultGeneratedDate(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Builds an A4 Landscape Monthly Payroll Statement PDF document.
 */
export function buildPayrollStatementPdf(
  records: StaffPayrollRecord[],
  policy: PayrollPolicy,
  templateInput?: InvoiceTemplate,
  options?: PayrollPdfOptions
): jsPDF {
  const template = templateInput || createDefaultInvoiceTemplate(policy.managerId);
  const accent = hexToRgb(template.accentColor);
  const softAccent = tintRgb(accent, 0.92);
  const totals = computePayrollPdfTotals(records);
  const generated = options?.generatedDate || defaultGeneratedDate();

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;

  // Accent top bar
  doc.setFillColor(accent[0], accent[1], accent[2]);
  doc.rect(0, 0, pageWidth, 3.2, 'F');

  // Firm identity left
  const logoOffset = drawBrandMarkOrLogo(doc, template, marginX, 10, 12, accent);
  const brandX = marginX + logoOffset;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(sanitizePdfText(template.companyName || 'Nexta Professional'), brandX, 14.8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    sanitizePdfText(template.tagline || 'Chartered Accountants & Corporate Advisory'),
    brandX,
    19.2
  );
  const addrLine = [template.address, template.cityStatePin].filter(Boolean).join(', ');
  if (addrLine) {
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(sanitizePdfText(addrLine), brandX, 23.2);
  }

  // Document meta right
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(accent[0], accent[1], accent[2]);
  doc.text('MONTHLY PAYROLL STATEMENT', pageWidth - marginX, 14.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Pay Period: ${sanitizePdfText(policy.monthKey)}   |   Generated: ${sanitizePdfText(generated)}`,
    pageWidth - marginX,
    19.3,
    { align: 'right' }
  );
  const scopeParts = [
    options?.departmentLabel && options.departmentLabel !== 'all'
      ? `Group: ${options.departmentLabel}`
      : 'Group: All Practice Groups',
    options?.windowLabel ? `Window: ${options.windowLabel}` : 'Full Period',
  ];
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(sanitizePdfText(scopeParts.join('   |   ')), pageWidth - marginX, 23.3, {
    align: 'right',
  });

  // Divider
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.35);
  doc.line(marginX, 27, pageWidth - marginX, 27);

  // 4-column Summary KPI Strip
  const kpiY = 31;
  const kpiH = 16;
  const kpiGap = 4;
  const kpiWidth = (pageWidth - marginX * 2 - kpiGap * 3) / 4;
  const kpis = [
    {
      label: 'TOTAL NET PAYABLE',
      value: formatPdfCurrencyINR(totals.net),
      sub: `Deductions: ${formatPdfCurrencyINR(totals.deductions)}`,
      highlight: true,
    },
    {
      label: 'STAFF INCLUDED',
      value: `${totals.staffCount} ${totals.staffCount === 1 ? 'Employee' : 'Employees'}`,
      sub: `Gross: ${formatPdfCurrencyINR(totals.gross)}`,
      highlight: false,
    },
    {
      label: 'VERIFIED SITE HOURS',
      value: `${totals.hours.toFixed(1)} hrs`,
      sub: `${totals.regularHours.toFixed(1)}h Reg | ${totals.overtimeHours.toFixed(1)}h OT`,
      highlight: false,
    },
    {
      label: 'ALLOWANCES & INCENTIVES',
      value: formatPdfCurrencyINR(totals.allowance + totals.bonus),
      sub: `Travel ${formatPdfCurrencyINR(totals.allowance)} | Bonus ${formatPdfCurrencyINR(totals.bonus)}`,
      highlight: false,
    },
  ];

  kpis.forEach((kpi, idx) => {
    const x = marginX + idx * (kpiWidth + kpiGap);
    if (kpi.highlight) {
      doc.setFillColor(softAccent[0], softAccent[1], softAccent[2]);
      doc.setDrawColor(accent[0], accent[1], accent[2]);
      doc.setLineWidth(0.35);
    } else {
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.25);
    }
    doc.roundedRect(x, kpiY, kpiWidth, kpiH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(kpi.highlight ? accent[0] : 100, kpi.highlight ? accent[1] : 116, kpi.highlight ? accent[2] : 139);
    doc.text(kpi.label, x + 3.5, kpiY + 4.8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(kpi.value, x + 3.5, kpiY + 10.1);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(sanitizePdfText(kpi.sub), x + 3.5, kpiY + 13.8);
  });

  // Payroll Breakdown Table
  const tableStartY = 52;
  if (records.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'No staff payroll records match the selected filters for this period.',
      pageWidth / 2,
      tableStartY + 18,
      { align: 'center' }
    );
  } else {
    autoTable(doc, {
      startY: tableStartY,
      margin: { left: marginX, right: marginX, bottom: 24 },
      head: [
        [
          'Staff Member & Role',
          'Site Hours',
          'Perf. Index',
          'Base Salary',
          'Site + OT Pay',
          'Allow. & Bonus',
          'Deductions',
          'Net Payable',
        ],
      ],
      body: buildPayrollStatementRows(records),
      foot: [
        [
          `TOTAL (${totals.staffCount} staff)`,
          `${totals.hours.toFixed(1)}h\n(${totals.overtimeHours.toFixed(1)} OT)`,
          '-',
          formatPdfCurrencyINR(totals.base),
          formatPdfCurrencyINR(totals.sitePay),
          formatPdfCurrencyINR(totals.allowance + totals.bonus),
          formatPdfCurrencyINR(totals.deductions),
          formatPdfCurrencyINR(totals.net),
        ],
      ],
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 8,
        cellPadding: { top: 3, right: 3, bottom: 3, left: 3 },
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.2,
        valign: 'middle',
      },
      headStyles: {
        fillColor: accent,
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 7.8,
        halign: 'right',
      },
      footStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
        fontSize: 8,
        halign: 'right',
        lineColor: [203, 213, 225],
        lineWidth: 0.3,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { halign: 'left', cellWidth: 'auto' },
        1: { halign: 'right', cellWidth: 38 },
        2: { halign: 'right', cellWidth: 35 },
        3: { halign: 'right', cellWidth: 26 },
        4: { halign: 'right', cellWidth: 26 },
        5: { halign: 'right', cellWidth: 27 },
        6: { halign: 'right', cellWidth: 26 },
        7: { halign: 'right', cellWidth: 28, fontStyle: 'bold' },
      },
      didParseCell: (hookData) => {
        if (hookData.section === 'head' && hookData.column.index === 0) {
          hookData.cell.styles.halign = 'left';
        }
        if (hookData.section === 'foot' && hookData.column.index === 0) {
          hookData.cell.styles.halign = 'left';
        }
      },
    });
  }

  // Formula & Signatory summary below table
  const afterTableY = getLastTableFinalY(doc, tableStartY + 26) + 8;
  const pageHeight = doc.internal.pageSize.getHeight();
  const sigY = afterTableY > pageHeight - 36 ? 24 : afterTableY;
  if (afterTableY > pageHeight - 36) {
    doc.addPage();
  }

  // Left: Policy note
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('ACTIVE PAYROLL POLICY PARAMETERS', marginX, sigY);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `OT Threshold: ${policy.overtimeThresholdHours} hrs/mo   |   OT Multiplier: ${policy.overtimeMultiplier}x   |   Multi-Site Allowance: ${formatPdfCurrencyINR(policy.multiSiteAllowancePerSite)}/site   |   Bonus Tiers: ${policy.bonusTierHighPct}% (High) / ${policy.bonusTierMidPct}% (Target)`,
    marginX,
    sigY + 4.5
  );
  doc.text(
    `Net Payroll in Words: ${amountToWordsINR(totals.net)}`,
    marginX,
    sigY + 9
  );

  // Right: Signatory
  const sigX = pageWidth - marginX - 58;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`For ${sanitizePdfText(template.companyName || 'Nexta Professional')}`, pageWidth - marginX, sigY, {
    align: 'right',
  });
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.line(sigX, sigY + 11, pageWidth - marginX, sigY + 11);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text(
    sanitizePdfText(template.signatoryName || 'Authorized Signatory'),
    pageWidth - marginX,
    sigY + 15,
    { align: 'right' }
  );
  if (template.signatoryTitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(sanitizePdfText(template.signatoryTitle), pageWidth - marginX, sigY + 18.5, {
      align: 'right',
    });
  }

  addPageNumbersFooter(
    doc,
    `${template.companyName || 'Nexta Professional'} | Confidential Monthly Payroll Statement (${policy.monthKey})`
  );

  return doc;
}

/**
 * Generates and downloads the Monthly Payroll Statement PDF file.
 */
export function exportPayrollStatementPdf(
  records: StaffPayrollRecord[],
  policy: PayrollPolicy,
  template?: InvoiceTemplate,
  options?: PayrollPdfOptions
): string {
  const doc = buildPayrollStatementPdf(records, policy, template, options);
  const filename = sanitizePdfFilename(`nexta-payroll-statement-${policy.monthKey}`);
  doc.save(filename);
  return filename;
}

/**
 * Builds an A4 Portrait single-employee Monthly Salary Slip (Payslip) PDF document.
 */
export function buildPayslipPdf(
  record: StaffPayrollRecord,
  policy: PayrollPolicy,
  templateInput?: InvoiceTemplate
): jsPDF {
  const template = templateInput || createDefaultInvoiceTemplate(policy.managerId);
  const accent = hexToRgb(template.accentColor);
  const softAccent = tintRgb(accent, 0.92);
  const pfDeduction = Math.round(record.statutoryDeductions * 0.55);
  const ptAndTds = record.statutoryDeductions - pfDeduction;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const contentW = pageWidth - marginX * 2;

  // Accent bar
  doc.setFillColor(accent[0], accent[1], accent[2]);
  doc.rect(0, 0, pageWidth, 3.5, 'F');

  // Header left
  const logoOffset = drawBrandMarkOrLogo(doc, template, marginX, 12, 13, accent);
  const brandX = marginX + logoOffset;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text(sanitizePdfText(template.companyName || 'Nexta Professional'), brandX, 17);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    sanitizePdfText(template.tagline || 'Chartered Accountants & Corporate Advisory'),
    brandX,
    21.8
  );
  const addrLine = [template.address, template.cityStatePin].filter(Boolean).join(', ');
  if (addrLine) {
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(sanitizePdfText(addrLine), brandX, 26);
  }

  // Header right
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(accent[0], accent[1], accent[2]);
  doc.text('SALARY SLIP', pageWidth - marginX, 16.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`Pay Period: ${sanitizePdfText(policy.monthKey)}`, pageWidth - marginX, 21.8, {
    align: 'right',
  });
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Issued: ${defaultGeneratedDate()}`, pageWidth - marginX, 26, { align: 'right' });

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.35);
  doc.line(marginX, 31, pageWidth - marginX, 31);

  // Employee & Attendance Info Box
  const infoY = 36;
  const infoH = 31;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(marginX, infoY, contentW, infoH, 2.5, 2.5, 'FD');

  const cols = [
    {
      label: 'EMPLOYEE',
      main: sanitizePdfText(record.staff.name),
      sub: `${sanitizePdfText(record.staff.designation)} | ${sanitizePdfText(record.staff.department)}`,
    },
    {
      label: 'HOURLY SITE RATE',
      main: `${formatPdfCurrencyINR(record.staff.hourlyRate)}/hr`,
      sub: `OT Multiplier: ${policy.overtimeMultiplier}x`,
    },
    {
      label: 'GPS VERIFIED HOURS',
      main: `${record.totalSiteHours.toFixed(1)} hrs`,
      sub: `${record.regularHours.toFixed(1)} reg | ${record.overtimeHours.toFixed(1)} OT`,
    },
    {
      label: 'PERFORMANCE & SITES',
      main: `${record.performance.performanceIndex}/100 (${sanitizePdfText(record.performance.tier)})`,
      sub: `${record.distinctSitesVisited} sites | ${record.siteShiftsCount} shifts`,
    },
  ];
  const colW = contentW / 2;
  cols.forEach((c, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = marginX + col * colW + 5;
    const y = infoY + row * 14 + 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(c.label, x, y);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(c.main, x, y + 4.1);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(71, 85, 105);
    doc.text(c.sub, x, y + 7.7);
  });

  // Side-by-side Earnings & Statutory Deductions
  const tablesY = 74;
  const halfGap = 6;
  const halfW = (contentW - halfGap) / 2;

  autoTable(doc, {
    startY: tablesY,
    margin: { left: marginX, right: pageWidth - (marginX + halfW) },
    tableWidth: halfW,
    head: [['Earnings', 'Amount']],
    body: [
      ['Monthly Base Retainer', formatPdfCurrencyINR(record.baseSalary)],
      [`Regular Site Hours (${record.regularHours.toFixed(1)}h)`, formatPdfCurrencyINR(record.regularSitePay)],
      [`Overtime Pay (${record.overtimeHours.toFixed(1)}h)`, formatPdfCurrencyINR(record.overtimePay)],
      [
        `Multi-Site Allowance (${record.distinctSitesVisited} sites)`,
        formatPdfCurrencyINR(record.multiSiteAllowance),
      ],
      [
        `Performance Bonus (${record.performance.bonusPct}%)`,
        formatPdfCurrencyINR(record.performanceBonus),
      ],
    ],
    foot: [['Gross Earnings', formatPdfCurrencyINR(record.grossSalary)]],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.2,
      cellPadding: 3.2,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: { fillColor: accent, textColor: [255, 255, 255], fontStyle: 'bold' },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { halign: 'left' },
      1: { halign: 'right', cellWidth: 28 },
    },
    didParseCell: (hookData) => {
      if ((hookData.section === 'head' || hookData.section === 'foot') && hookData.column.index === 1) {
        hookData.cell.styles.halign = 'right';
      }
    },
  });

  const leftEndY = getLastTableFinalY(doc, tablesY + 55);

  autoTable(doc, {
    startY: tablesY,
    margin: { left: marginX + halfW + halfGap, right: marginX },
    tableWidth: halfW,
    head: [['Statutory Deductions', 'Amount']],
    body: [
      ['Employee Provident Fund (PF)', formatPdfCurrencyINR(pfDeduction)],
      ['Professional Tax & TDS (Sec 192)', formatPdfCurrencyINR(ptAndTds)],
    ],
    foot: [['Total Deductions', formatPdfCurrencyINR(record.statutoryDeductions)]],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.2,
      cellPadding: 3.2,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: { fillColor: [51, 65, 85], textColor: [255, 255, 255], fontStyle: 'bold' },
    footStyles: {
      fillColor: [254, 242, 242],
      textColor: [153, 27, 27],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { halign: 'left' },
      1: { halign: 'right', cellWidth: 28 },
    },
    didParseCell: (hookData) => {
      if ((hookData.section === 'head' || hookData.section === 'foot') && hookData.column.index === 1) {
        hookData.cell.styles.halign = 'right';
      }
    },
  });

  const rightEndY = getLastTableFinalY(doc, tablesY + 35);
  const netBoxY = Math.max(leftEndY, rightEndY) + 9;

  // Net Salary Payable Highlight Banner
  doc.setFillColor(softAccent[0], softAccent[1], softAccent[2]);
  doc.setDrawColor(accent[0], accent[1], accent[2]);
  doc.setLineWidth(0.5);
  doc.roundedRect(marginX, netBoxY, contentW, 20, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(accent[0], accent[1], accent[2]);
  doc.text('NET SALARY PAYABLE', marginX + 5, netBoxY + 6.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(amountToWordsINR(record.netSalary), marginX + 5, netBoxY + 12.2, {
    maxWidth: contentW - 65,
  });
  doc.text('Mode: Direct NEFT Bank Transfer', marginX + 5, netBoxY + 16.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(formatPdfCurrencyINR(record.netSalary), pageWidth - marginX - 5, netBoxY + 12.2, {
    align: 'right',
  });

  // Shift summary table if shifts exist
  let cursorY = netBoxY + 29;
  if (record.shiftLogs.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`Verified Client-Site Shift Summary (${record.shiftLogs.length} shifts)`, marginX, cursorY);

    autoTable(doc, {
      startY: cursorY + 3,
      margin: { left: marginX, right: marginX, bottom: 26 },
      head: [['Date', 'Time Window', 'Client Site', 'Notes', 'Hours']],
      body: record.shiftLogs.slice(0, 20).map((log) => [
        sanitizePdfText(log.workDate),
        sanitizePdfText(`${log.checkInTime} - ${log.checkOutTime}`),
        sanitizePdfText(log.clientName),
        sanitizePdfText(log.notes || '-'),
        `${log.hoursWorked.toFixed(1)}h`,
      ]),
      theme: 'striped',
      styles: {
        font: 'helvetica',
        fontSize: 7.4,
        cellPadding: 2.3,
        textColor: [51, 65, 85],
      },
      headStyles: { fillColor: [241, 245, 249], textColor: [30, 41, 59], fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 23 },
        1: { cellWidth: 26 },
        2: { cellWidth: 46 },
        3: { cellWidth: 'auto' },
        4: { cellWidth: 18, halign: 'right' },
      },
      didParseCell: (hookData) => {
        if (hookData.section === 'head' && hookData.column.index === 4) {
          hookData.cell.styles.halign = 'right';
        }
      },
    });
    cursorY = getLastTableFinalY(doc, cursorY + 20) + 12;
  }

  // Signatory block
  const pageHeight = doc.internal.pageSize.getHeight();
  const sigY = Math.min(Math.max(cursorY + 4, 155), pageHeight - 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('This is a computer-generated salary slip verified against GPS duty logs.', marginX, sigY + 11);

  const sigX = pageWidth - marginX - 58;
  doc.text(`For ${sanitizePdfText(template.companyName || 'Nexta Professional')}`, pageWidth - marginX, sigY, {
    align: 'right',
  });
  doc.setDrawColor(148, 163, 184);
  doc.line(sigX, sigY + 10, pageWidth - marginX, sigY + 10);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(15, 23, 42);
  doc.text(sanitizePdfText(template.signatoryName || 'Authorized Signatory'), pageWidth - marginX, sigY + 14, {
    align: 'right',
  });
  if (template.signatoryTitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(sanitizePdfText(template.signatoryTitle), pageWidth - marginX, sigY + 17.5, {
      align: 'right',
    });
  }

  addPageNumbersFooter(
    doc,
    `${template.companyName || 'Nexta Professional'} | Payslip - ${record.staff.name} (${policy.monthKey})`
  );

  return doc;
}

/**
 * Generates and downloads a single employee's Monthly Salary Slip (Payslip) PDF.
 */
export function exportPayslipPdf(
  record: StaffPayrollRecord,
  policy: PayrollPolicy,
  template?: InvoiceTemplate
): string {
  const doc = buildPayslipPdf(record, policy, template);
  const filename = sanitizePdfFilename(`nexta-payslip-${record.staff.name}-${policy.monthKey}`);
  doc.save(filename);
  return filename;
}

/**
 * Builds an A4 Portrait Client Tax Invoice / Bill PDF mirroring the active
 * InvoiceTemplate branding/layout and ComplianceConfig GST/TDS ON/OFF rules.
 */
export function buildClientInvoicePdf(
  invoice: ClientInvoice,
  client: ClientSite | undefined,
  templateInput: InvoiceTemplate,
  complianceConfig?: ComplianceConfig
): jsPDF {
  const template = templateInput || createDefaultInvoiceTemplate(invoice.managerId);
  const accent = hexToRgb(template.accentColor);
  const softAccent = tintRgb(accent, 0.93);
  const tax = buildInvoiceTaxLines(invoice, template, complianceConfig);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentW = pageWidth - marginX * 2;

  const isModern = template.layout === 'modern';
  const isMinimal = template.layout === 'minimal';

  // Header block styled per template.layout
  let headerBottomY = 44;
  if (isModern) {
    const bannerH = 40;
    doc.setFillColor(accent[0], accent[1], accent[2]);
    doc.rect(0, 0, pageWidth, bannerH, 'F');
    headerBottomY = bannerH + 6;
  } else if (isMinimal) {
    doc.setDrawColor(accent[0], accent[1], accent[2]);
    doc.setLineWidth(0.7);
    doc.line(marginX, 10, pageWidth - marginX, 10);
    headerBottomY = 45;
  } else {
    doc.setFillColor(accent[0], accent[1], accent[2]);
    doc.rect(0, 0, pageWidth, 3.8, 'F');
    headerBottomY = 44;
  }

  const headTopY = isModern ? 9 : isMinimal ? 15 : 12;
  const logoSize = template.logoSize === 'lg' ? 16 : template.logoSize === 'sm' ? 10 : 13;
  const logoOffset = drawBrandMarkOrLogo(doc, template, marginX, headTopY, logoSize, accent, isModern);
  const brandX = marginX + logoOffset;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  doc.setTextColor(isModern ? 255 : 15, isModern ? 255 : 23, isModern ? 255 : 42);
  doc.text(sanitizePdfText(template.companyName || 'Nexta Professional'), brandX, headTopY + 5);

  let brandCursorY = headTopY + 9.2;
  doc.setFont('helvetica', 'normal');
  if (template.tagline) {
    doc.setFontSize(8.2);
    doc.setTextColor(isModern ? 241 : 71, isModern ? 245 : 85, isModern ? 249 : 105);
    doc.text(sanitizePdfText(template.tagline), brandX, brandCursorY, { maxWidth: 96 });
    brandCursorY += 4;
  }

  const addressBits = [template.address, template.cityStatePin].filter(Boolean).join(', ');
  if (addressBits) {
    doc.setFontSize(7.2);
    doc.setTextColor(isModern ? 226 : 100, isModern ? 232 : 116, isModern ? 240 : 139);
    const wrapped = doc.splitTextToSize(sanitizePdfText(addressBits), 96);
    doc.text(wrapped, brandX, brandCursorY);
    brandCursorY += wrapped.length * 3.3;
  }

  const contactBits = [template.phone, template.email, template.website]
    .filter((v) => v && v.trim().length > 0)
    .join(' | ');
  if (contactBits) {
    doc.setFontSize(7);
    doc.setTextColor(isModern ? 226 : 100, isModern ? 232 : 116, isModern ? 240 : 139);
    doc.text(sanitizePdfText(contactBits), brandX, brandCursorY, { maxWidth: 96 });
    brandCursorY += 3.5;
  }

  if (template.showGstinPan) {
    const taxBits = [
      template.gstin ? `GSTIN: ${template.gstin}` : '',
      template.pan ? `PAN: ${template.pan}` : '',
      template.stateCode ? `State: ${template.stateCode}` : '',
    ]
      .filter(Boolean)
      .join(' | ');
    if (taxBits) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.1);
      doc.setTextColor(isModern ? 255 : 51, isModern ? 255 : 65, isModern ? 255 : 85);
      doc.text(sanitizePdfText(taxBits), brandX, brandCursorY + 0.5, { maxWidth: 98 });
      brandCursorY += 4;
    }
  }

  // Right-side invoice meta
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(isModern ? 255 : accent[0], isModern ? 255 : accent[1], isModern ? 255 : accent[2]);
  doc.text(tax.displayTitle.toUpperCase(), pageWidth - marginX, headTopY + 4.8, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(isModern ? 255 : 15, isModern ? 255 : 23, isModern ? 255 : 42);
  doc.text(sanitizePdfText(invoice.invoiceNumber), pageWidth - marginX, headTopY + 10.5, {
    align: 'right',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(isModern ? 241 : 71, isModern ? 245 : 85, isModern ? 249 : 105);
  doc.text(`Issued: ${sanitizePdfText(invoice.issueDate)}`, pageWidth - marginX, headTopY + 15.2, {
    align: 'right',
  });
  doc.text(`Due: ${sanitizePdfText(invoice.dueDate)}`, pageWidth - marginX, headTopY + 19.2, {
    align: 'right',
  });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  if (isModern) {
    doc.setTextColor(255, 255, 255);
  } else if (invoice.status === 'paid') {
    doc.setTextColor(4, 120, 87);
  } else if (invoice.status === 'overdue') {
    doc.setTextColor(185, 28, 28);
  } else {
    doc.setTextColor(accent[0], accent[1], accent[2]);
  }
  doc.text(`STATUS: ${invoice.status.toUpperCase()}`, pageWidth - marginX, headTopY + 23.4, {
    align: 'right',
  });

  const dividerY = Math.max(headerBottomY, brandCursorY + 4);
  if (!isModern) {
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.35);
    doc.line(marginX, dividerY, pageWidth - marginX, dividerY);
  }

  // Bill To & Engagement Metadata Box
  const billY = dividerY + (isModern ? 1 : 6);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.25);
  doc.roundedRect(marginX, billY, contentW, 25, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(accent[0], accent[1], accent[2]);
  doc.text('BILLED TO', marginX + 4.5, billY + 5.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(sanitizePdfText(invoice.clientName), marginX + 4.5, billY + 10.2, { maxWidth: 108 });

  const clientDetails = [
    client?.siteCode ? `Site Code: ${client.siteCode}` : '',
    client?.address || '',
    client?.city || '',
  ]
    .filter(Boolean)
    .join(', ');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  if (clientDetails) {
    doc.text(sanitizePdfText(clientDetails), marginX + 4.5, billY + 14.8, { maxWidth: 112 });
  }
  if (template.placeOfSupply) {
    doc.text(
      `Place of Supply: ${sanitizePdfText(template.placeOfSupply)}`,
      marginX + 4.5,
      billY + 20.4
    );
  }

  // Right side of Bill To box
  const metaRightX = marginX + contentW - 4.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(100, 116, 139);
  doc.text('ENGAGEMENT SUMMARY', metaRightX, billY + 5.2, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(30, 41, 59);
  doc.text(`Billing Period: ${sanitizePdfText(invoice.billingMonth)}`, metaRightX, billY + 10.2, {
    align: 'right',
  });
  doc.text(`SAC Code: ${sanitizePdfText(template.sacCode || '998221')}`, metaRightX, billY + 14.8, {
    align: 'right',
  });
  if (client?.workCategory) {
    doc.text(`Category: ${sanitizePdfText(client.workCategory)}`, metaRightX, billY + 19.4, {
      align: 'right',
    });
  }

  // Service Line Items Table
  const effectiveRate =
    invoice.billableHours > 0
      ? Math.round(invoice.subtotal / invoice.billableHours)
      : invoice.subtotal;

  const headRow = template.showHoursColumn
    ? ['Description of Services', 'SAC', 'Hours', 'Avg Rate', 'Taxable Value']
    : ['Description of Services', 'SAC', 'Taxable Value'];
  const descSub = template.showHoursColumn
    ? `Professional engagement services for ${sanitizePdfText(invoice.billingMonth)}.`
    : `Agreed professional fee for ${sanitizePdfText(invoice.billingMonth)}.`;
  const bodyRow = template.showHoursColumn
    ? [
        `${sanitizePdfText(invoice.workScope)}\n${descSub}`,
        sanitizePdfText(template.sacCode || '998221'),
        `${invoice.billableHours}h`,
        `${formatPdfCurrencyINR(effectiveRate)}/h`,
        formatPdfCurrencyINR(invoice.subtotal),
      ]
    : [
        `${sanitizePdfText(invoice.workScope)}\n${descSub}`,
        sanitizePdfText(template.sacCode || '998221'),
        formatPdfCurrencyINR(invoice.subtotal),
      ];

  const colStyles: Record<number, { halign?: 'left' | 'right' | 'center'; cellWidth?: number; fontStyle?: 'normal' | 'bold' }> =
    template.showHoursColumn
      ? {
          0: { halign: 'left' },
          1: { halign: 'right', cellWidth: 22 },
          2: { halign: 'right', cellWidth: 18 },
          3: { halign: 'right', cellWidth: 28 },
          4: { halign: 'right', cellWidth: 32, fontStyle: 'bold' },
        }
      : {
          0: { halign: 'left' },
          1: { halign: 'right', cellWidth: 26 },
          2: { halign: 'right', cellWidth: 36, fontStyle: 'bold' },
        };

  autoTable(doc, {
    startY: billY + 32,
    margin: { left: marginX, right: marginX },
    head: [headRow],
    body: [bodyRow],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 4,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.25,
      valign: 'top',
    },
    headStyles: {
      fillColor: isMinimal ? [241, 245, 249] : accent,
      textColor: isMinimal ? [15, 23, 42] : [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    columnStyles: colStyles,
    didParseCell: (hookData) => {
      if (hookData.section === 'head' && hookData.column.index > 0) {
        hookData.cell.styles.halign = 'right';
      }
    },
  });

  // Lower Two-Column Section: Bank & Terms (Left) + Totals Breakdown (Right)
  const lowerY = getLastTableFinalY(doc, billY + 58) + 9;
  const leftW = 86;
  const rightX = marginX + leftW + 10;
  const rightW = contentW - leftW - 10;

  let leftY = lowerY;
  if (template.showBankDetails) {
    const bankLines: string[] = [];
    if (template.bankBeneficiary) bankLines.push(`Beneficiary: ${sanitizePdfText(template.bankBeneficiary)}`);
    if (template.bankName) bankLines.push(`Bank: ${sanitizePdfText(template.bankName)}`);
    const acLine = [
      template.bankAccountNumber ? `A/c No: ${sanitizePdfText(template.bankAccountNumber)}` : '',
      template.bankIfsc ? `IFSC: ${sanitizePdfText(template.bankIfsc)}` : '',
    ]
      .filter(Boolean)
      .join(' | ');
    if (acLine) bankLines.push(acLine);
    if (template.upiId) bankLines.push(`UPI ID: ${sanitizePdfText(template.upiId)}`);

    if (bankLines.length > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.3);
      doc.setTextColor(accent[0], accent[1], accent[2]);
      doc.text('BANK & SETTLEMENT DETAILS', marginX, leftY);
      leftY += 4.5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(51, 65, 85);
      bankLines.forEach((line) => {
        doc.text(line, marginX, leftY, { maxWidth: leftW });
        leftY += 4;
      });
      leftY += 3;
    }
  }

  if (template.paymentTerms) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text('TERMS & REMARKS', marginX, leftY);
    leftY += 4.2;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(100, 116, 139);
    const wrappedTerms = doc.splitTextToSize(sanitizePdfText(template.paymentTerms), leftW);
    doc.text(wrappedTerms, marginX, leftY);
    leftY += wrappedTerms.length * 3.5;
  }

  // Right: Totals Table
  let rY = lowerY;
  const drawTotalRow = (
    label: string,
    val: string,
    bold = false,
    color: Rgb = [15, 23, 42]
  ) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 8.6 : 8.2);
    doc.setTextColor(bold ? color[0] : 71, bold ? color[1] : 85, bold ? color[2] : 105);
    doc.text(sanitizePdfText(label), rightX, rY, { maxWidth: rightW - 22 });
    doc.setTextColor(color[0], color[1], color[2]);
    doc.text(val, rightX + rightW, rY, { align: 'right' });
    rY += 5.8;
  };

  drawTotalRow(
    tax.showGst ? 'Taxable Professional Fees' : 'Professional Fees',
    formatPdfCurrencyINR(invoice.subtotal)
  );
  tax.gstLines.forEach((gl) => {
    drawTotalRow(gl.label, formatPdfCurrencyINR(gl.amount));
  });

  if (tax.showIntermediateTotal) {
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(rightX, rY - 2.6, rightX + rightW, rY - 2.6);
    rY += 1.4;
    drawTotalRow(tax.intermediateTotalLabel, formatPdfCurrencyINR(invoice.totalAmount), true);
  }

  if (tax.showTds) {
    drawTotalRow(tax.tdsLabel, `- ${formatPdfCurrencyINR(invoice.tdsAmount)}`, false, [180, 83, 9]);
  }

  // Highlighted Payable Box
  const payableBoxY = rY + 2;
  doc.setFillColor(softAccent[0], softAccent[1], softAccent[2]);
  doc.setDrawColor(accent[0], accent[1], accent[2]);
  doc.setLineWidth(0.45);
  doc.roundedRect(rightX - 2, payableBoxY, rightW + 2, 13.5, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(15, 23, 42);
  doc.text(tax.payableLabel, rightX + 1.5, payableBoxY + 8.1);

  doc.setFontSize(11.5);
  doc.setTextColor(accent[0], accent[1], accent[2]);
  doc.text(formatPdfCurrencyINR(tax.payableAmount), rightX + rightW - 2, payableBoxY + 8.3, {
    align: 'right',
  });

  // Amount in words band
  const wordsY = Math.max(leftY, payableBoxY + 16) + 6;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.2);
  doc.roundedRect(marginX, wordsY, contentW, 10, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(100, 116, 139);
  doc.text('AMOUNT IN WORDS:', marginX + 3.5, wordsY + 6.2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(15, 23, 42);
  doc.text(amountToWordsINR(tax.payableAmount), marginX + 31, wordsY + 6.2, {
    maxWidth: contentW - 35,
  });

  // Footer note & Signatory
  const sigBaseY = Math.min(Math.max(wordsY + 22, 215), pageHeight - 40);
  if (template.showSignatory || template.footerNote) {
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(marginX, sigBaseY - 6, pageWidth - marginX, sigBaseY - 6);
  }
  if (template.footerNote) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(sanitizePdfText(template.footerNote), marginX, sigBaseY + 10, { maxWidth: 100 });
  }
  if (template.showSignatory) {
    const sigX = pageWidth - marginX - 58;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `For ${sanitizePdfText(template.companyName || 'Nexta Professional')}`,
      pageWidth - marginX,
      sigBaseY,
      { align: 'right' }
    );
    doc.setDrawColor(148, 163, 184);
    doc.line(sigX, sigBaseY + 10, pageWidth - marginX, sigBaseY + 10);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(
      sanitizePdfText(template.signatoryName || 'Authorized Signatory'),
      pageWidth - marginX,
      sigBaseY + 14.5,
      { align: 'right' }
    );
    if (template.signatoryTitle) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(100, 116, 139);
      doc.text(sanitizePdfText(template.signatoryTitle), pageWidth - marginX, sigBaseY + 18.2, {
        align: 'right',
      });
    }
  }

  addPageNumbersFooter(
    doc,
    `${template.companyName || 'Nexta Professional'} | ${tax.displayTitle} ${invoice.invoiceNumber}`
  );

  return doc;
}

/**
 * Generates and downloads a Client Tax Invoice / Bill PDF file.
 */
export function exportClientInvoicePdf(
  invoice: ClientInvoice,
  client: ClientSite | undefined,
  template: InvoiceTemplate,
  complianceConfig?: ComplianceConfig
): string {
  const doc = buildClientInvoicePdf(invoice, client, template, complianceConfig);
  const filename = sanitizePdfFilename(`nexta-invoice-${invoice.invoiceNumber}`);
  doc.save(filename);
  return filename;
}
