import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ClientInvoice,
  ClientSite,
  PayrollPolicy,
  StaffPayrollRecord,
} from '../types';
import { createDefaultComplianceConfig } from './compliance';
import { createDefaultInvoiceTemplate } from './invoiceTemplate';
import {
  amountToWordsINR,
  buildClientInvoicePdf,
  buildInvoiceTaxLines,
  buildPayrollStatementPdf,
  buildPayrollStatementRows,
  buildPayslipPdf,
  computePayrollPdfTotals,
  detectImageFormat,
  formatPdfCurrencyINR,
  hexToRgb,
  sanitizePdfFilename,
  sanitizePdfText,
} from './pdfExport';

const samplePolicy: PayrollPolicy = {
  id: 'pol_1',
  monthKey: '2026-12',
  overtimeThresholdHours: 160,
  overtimeMultiplier: 1.5,
  multiSiteAllowancePerSite: 1200,
  bonusTierHighPct: 12,
  bonusTierMidPct: 6,
  managerId: 'mgr_1',
};

const sampleRecord: StaffPayrollRecord = {
  staff: {
    id: 'st_1',
    ownerId: 'mgr_1',
    name: 'Priya Sharma',
    designation: 'Senior Auditor',
    department: 'Statutory Audit',
    avatarUrl: '',
    baseSalary: 45000,
    hourlyRate: 450,
    status: 'on-site',
    currentSiteId: 'cl_1',
    currentLat: 12.97,
    currentLng: 77.59,
    lastCheckInAt: '09:00',
  },
  totalSiteHours: 170,
  regularHours: 160,
  overtimeHours: 10,
  distinctSitesVisited: 3,
  multiSiteDays: 5,
  siteShiftsCount: 1,
  baseSalary: 45000,
  regularSitePay: 72000,
  overtimePay: 6750,
  multiSiteAllowance: 3600,
  performanceBonus: 5400,
  grossSalary: 132750,
  statutoryDeductions: 10620,
  netSalary: 122130,
  performance: {
    staffId: 'st_1',
    totalTasks: 10,
    completedTasks: 9,
    completionRatePct: 90,
    avgQualityScore: 92,
    utilizationRatePct: 95,
    performanceIndex: 92,
    tier: 'High Performer',
    bonusPct: 12,
  },
  shiftLogs: [
    {
      id: 'log_1',
      staffId: 'st_1',
      staffUid: 'uid_1',
      staffName: 'Priya Sharma',
      clientId: 'cl_1',
      clientName: 'Acme Precision Pvt Ltd',
      workDate: '2026-12-03',
      checkInTime: '09:30',
      checkOutTime: '18:00',
      hoursWorked: 8.5,
      lat: 12.97,
      lng: 77.59,
      geofenceVerified: true,
      distanceMeters: 22,
      notes: 'Q3 GST reconciliation & stock verification',
      managerId: 'mgr_1',
    },
  ],
  completedTasksList: [],
};

const sampleClient: ClientSite = {
  id: 'cl_1',
  name: 'Acme Precision Pvt Ltd',
  siteCode: 'ACME-01',
  workCategory: 'Statutory Audit',
  city: 'Bengaluru',
  address: '42 MG Road',
  lat: 12.97,
  lng: 77.59,
  geofenceRadiusMeters: 150,
  managerId: 'mgr_1',
};

const sampleInvoice: ClientInvoice = {
  id: 'inv_1',
  invoiceNumber: 'NXT-2026-001',
  clientId: 'cl_1',
  clientName: 'Acme Precision Pvt Ltd',
  billingMonth: '2026-12',
  workScope: 'Monthly Statutory Audit & GST Filing Retainer',
  billableHours: 24,
  subtotal: 60000,
  gstRatePct: 18,
  gstAmount: 10800,
  tdsRatePct: 10,
  tdsAmount: 6000,
  totalAmount: 70800,
  netReceivable: 64800,
  status: 'sent',
  issueDate: '2026-12-01',
  dueDate: '2026-12-16',
  paidDate: '',
  managerId: 'mgr_1',
};

function startsWithPdfHeader(buf: ArrayBuffer): boolean {
  const bytes = new Uint8Array(buf.slice(0, 5));
  const header = String.fromCharCode(...bytes);
  return header === '%PDF-';
}

test('sanitizePdfText replaces unsupported Helvetica Unicode symbols', () => {
  assert.equal(sanitizePdfText('₹45,000 — Q3 · Audit → Done'), 'Rs. 45,000 - Q3 | Audit -> Done');
  assert.equal(sanitizePdfText('−₹1,200 “net”…'), '-Rs. 1,200 "net"...');
});

test('formatPdfCurrencyINR formats Indian grouping and negatives cleanly', () => {
  assert.equal(formatPdfCurrencyINR(125000), 'Rs. 1,25,000');
  assert.equal(formatPdfCurrencyINR(12500000), 'Rs. 1,25,00,000');
  assert.equal(formatPdfCurrencyINR(-5000), '-Rs. 5,000');
  assert.equal(formatPdfCurrencyINR(Number.NaN), 'Rs. 0');
});

test('sanitizePdfFilename creates safe lowercase .pdf names', () => {
  assert.equal(sanitizePdfFilename('Nexta Payslip: Priya Sharma (2026-12)'), 'nexta-payslip-priya-sharma-2026-12.pdf');
  assert.equal(sanitizePdfFilename('NXT/2026/001.pdf'), 'nxt-2026-001.pdf');
  assert.equal(sanitizePdfFilename('   '), 'nexta-document.pdf');
});

test('hexToRgb and detectImageFormat validate inputs safely', () => {
  assert.deepEqual(hexToRgb('#0F766E'), [15, 118, 110]);
  assert.deepEqual(hexToRgb('invalid'), [29, 78, 216]);
  assert.equal(detectImageFormat('data:image/png;base64,iVBORw0KGgo='), 'PNG');
  assert.equal(detectImageFormat('data:image/jpeg;base64,/9j/4AAQ='), 'JPEG');
  assert.equal(detectImageFormat('data:image/webp;base64,UklGRg=='), 'WEBP');
  assert.equal(detectImageFormat('https://example.com/logo.png'), null);
  assert.equal(detectImageFormat('data:image/svg+xml;base64,PHN2Zz4='), null);
});

test('amountToWordsINR handles Indian numbering cleanly', () => {
  assert.equal(amountToWordsINR(0), 'Rupees Zero Only');
  assert.equal(amountToWordsINR(64800), 'Rupees Sixty Four Thousand Eight Hundred Only');
  assert.equal(amountToWordsINR(122130), 'Rupees One Lakh Twenty Two Thousand One Hundred Thirty Only');
});

test('computePayrollPdfTotals and buildPayrollStatementRows match records', () => {
  const totals = computePayrollPdfTotals([sampleRecord]);
  assert.equal(totals.staffCount, 1);
  assert.equal(totals.hours, 170);
  assert.equal(totals.net, 122130);
  const rows = buildPayrollStatementRows([sampleRecord]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].length, 8);
  assert.equal(rows[0][7], 'Rs. 1,22,130');
});

test('buildInvoiceTaxLines respects GST ON/OFF, IGST vs CGST/SGST, and TDS ON/OFF', () => {
  const template = createDefaultInvoiceTemplate('mgr_1');
  const cfg = createDefaultComplianceConfig('mgr_1');

  const splitGst = buildInvoiceTaxLines(sampleInvoice, template, { ...cfg, gstMode: 'cgst_sgst' });
  assert.equal(splitGst.showGst, true);
  assert.equal(splitGst.showTds, true);
  assert.equal(splitGst.displayTitle, 'GST Tax Invoice');
  assert.equal(splitGst.gstLines.length, 2);
  assert.equal(splitGst.payableAmount, 64800);

  const igst = buildInvoiceTaxLines(sampleInvoice, template, { ...cfg, gstMode: 'igst' });
  assert.equal(igst.gstLines.length, 1);
  assert.equal(igst.gstLines[0].label, 'IGST (18%)');
  assert.equal(igst.gstLines[0].amount, 10800);

  const noTax = buildInvoiceTaxLines(sampleInvoice, template, {
    ...cfg,
    gstEnabled: false,
    tdsEnabled: false,
  });
  assert.equal(noTax.showGst, false);
  assert.equal(noTax.showTds, false);
  assert.equal(noTax.displayTitle, 'Invoice');
  assert.equal(noTax.gstLines.length, 0);
  assert.equal(noTax.payableAmount, sampleInvoice.totalAmount);
});

test('PDF generators return valid %PDF- binary documents in Node', () => {
  const template = {
    ...createDefaultInvoiceTemplate('mgr_1'),
    address: 'Prestige Trade Tower',
    cityStatePin: 'Bengaluru 560001',
    gstin: '29ABCDE1234F1Z5',
    pan: 'ABCDE1234F',
    bankName: 'HDFC Bank',
    bankAccountNumber: '50200012345678',
    bankIfsc: 'HDFC0000123',
    upiId: 'nexta@hdfcbank',
  };
  const cfg = createDefaultComplianceConfig('mgr_1');

  const payrollDoc = buildPayrollStatementPdf([sampleRecord], samplePolicy, template);
  assert.equal(startsWithPdfHeader(payrollDoc.output('arraybuffer')), true);
  assert.ok(payrollDoc.output('arraybuffer').byteLength > 2000);

  const emptyPayrollDoc = buildPayrollStatementPdf([], samplePolicy, template);
  assert.equal(startsWithPdfHeader(emptyPayrollDoc.output('arraybuffer')), true);

  const payslipDoc = buildPayslipPdf(sampleRecord, samplePolicy, template);
  assert.equal(startsWithPdfHeader(payslipDoc.output('arraybuffer')), true);

  const classicInvDoc = buildClientInvoicePdf(sampleInvoice, sampleClient, { ...template, layout: 'classic' }, cfg);
  assert.equal(startsWithPdfHeader(classicInvDoc.output('arraybuffer')), true);

  const modernInvDoc = buildClientInvoicePdf(sampleInvoice, sampleClient, { ...template, layout: 'modern', showHoursColumn: true }, cfg);
  assert.equal(startsWithPdfHeader(modernInvDoc.output('arraybuffer')), true);

  const minimalInvDoc = buildClientInvoicePdf(
    sampleInvoice,
    sampleClient,
    { ...template, layout: 'minimal' },
    { ...cfg, gstEnabled: false, tdsEnabled: false }
  );
  assert.equal(startsWithPdfHeader(minimalInvDoc.output('arraybuffer')), true);
});
