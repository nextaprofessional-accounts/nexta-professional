import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTemplatePreviewInvoice,
  createDefaultInvoiceTemplate,
  formatInvoiceNumber,
  INVOICE_TEMPLATE_LIMITS,
  isValidHexColor,
  isValidLogoSource,
  normalizeInvoicePrefix,
  sanitizeInvoiceTemplate,
} from './invoiceTemplate';

test('createDefaultInvoiceTemplate initializes clean ready-to-use defaults', () => {
  const tpl = createDefaultInvoiceTemplate('uid_123456789');
  assert.equal(tpl.id, 'inv_tpl_uid_123456789');
  assert.equal(tpl.companyName, 'Nexta Professional');
  assert.equal(tpl.layout, 'classic');
  assert.equal(tpl.accentColor, '#1D4ED8');
  assert.equal(tpl.logoDataUrl, '');
  assert.equal(tpl.gstin, '');
  assert.equal(tpl.bankAccountNumber, '');
  assert.equal(tpl.showLogo, true);
  assert.equal(tpl.showHoursColumn, false);
});

test('isValidLogoSource accepts valid PNG/WebP data URIs and HTTPS URLs, and blocks XSS vectors', () => {
  const validPng =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  assert.equal(isValidLogoSource(''), true);
  assert.equal(isValidLogoSource(validPng), true);
  assert.equal(isValidLogoSource('https://cdn.example.com/logo.png'), true);

  // Blocked vectors
  assert.equal(isValidLogoSource('javascript:alert(1)'), false);
  assert.equal(isValidLogoSource('data:text/html;base64,PHNjcmlwdD4='), false);
  assert.equal(isValidLogoSource('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isValidLogoSource('http://insecure.example.com/logo.png'), false);
  assert.equal(
    isValidLogoSource('data:image/png;base64,' + 'A'.repeat(INVOICE_TEMPLATE_LIMITS.logoDataUrl + 10)),
    false
  );
});

test('sanitizeInvoiceTemplate clamps lengths, normalizes hex/prefix, and strips unsafe logos', () => {
  const sanitized = sanitizeInvoiceTemplate(
    {
      companyName: '  Nexta Advisory LLP  ',
      gstin: '27aaacn1234f1z5',
      pan: 'aaacn1234f',
      bankIfsc: 'icic0000102',
      accentColor: 'not-a-color',
      layout: 'invalid' as unknown as 'classic',
      invoicePrefix: 'np-2026!',
      logoDataUrl: 'javascript:alert(1)',
      address: 'X'.repeat(400),
      showBankDetails: false,
    },
    'mgr_01'
  );

  assert.equal(sanitized.companyName, 'Nexta Advisory LLP');
  assert.equal(sanitized.gstin, '27AAACN1234F1Z5');
  assert.equal(sanitized.pan, 'AAACN1234F');
  assert.equal(sanitized.bankIfsc, 'ICIC0000102');
  assert.equal(sanitized.accentColor, '#1D4ED8');
  assert.equal(sanitized.layout, 'classic');
  assert.equal(sanitized.invoicePrefix, 'NP2026');
  assert.equal(sanitized.logoDataUrl, '');
  assert.equal(sanitized.address.length, INVOICE_TEMPLATE_LIMITS.address);
  assert.equal(sanitized.showBankDetails, false);
});

test('formatInvoiceNumber and hex validation work reliably', () => {
  assert.equal(formatInvoiceNumber('NP', '2026', 7), 'NP-2026-007');
  assert.equal(formatInvoiceNumber('a', '2026', 12), 'NXT-2026-012');
  assert.equal(normalizeInvoicePrefix(' ca_firm '), 'CAFIRM');
  assert.equal(isValidHexColor('#047857'), true);
  assert.equal(isValidHexColor('#04785'), false);

  const tpl = sanitizeInvoiceTemplate({ invoicePrefix: 'CAP' }, 'local');
  const sample = buildTemplatePreviewInvoice(tpl, '2026-12');
  assert.equal(sample.invoiceNumber, 'CAP-2026-001');
  assert.equal(sample.totalAmount, 70800);
  assert.equal(sample.netReceivable, 64800);
});
