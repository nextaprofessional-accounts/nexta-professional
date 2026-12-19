import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultComplianceConfig,
  findTdsOptionByRate,
  formatClientDefaultScope,
  getClientTaskCategories,
  getDefaultBillingTaxRates,
  sanitizeComplianceConfig,
} from './compliance';
import { ClientSite } from '../types';

test('createDefaultComplianceConfig returns sensible editable GST, TDS, and compliance items', () => {
  const cfg = createDefaultComplianceConfig('uid_abc123');
  assert.equal(cfg.id, 'cmp_cfg_uid_abc123');
  assert.equal(cfg.gstEnabled, true);
  assert.equal(cfg.gstRatePct, 18);
  assert.equal(cfg.gstMode, 'cgst_sgst');
  assert.equal(cfg.tdsEnabled, true);
  assert.ok(cfg.tdsOptions.length >= 4);
  assert.ok(cfg.complianceItems.length >= 4);
});

test('sanitizeComplianceConfig clamps values, deduplicates IDs, and falls back gracefully', () => {
  const cfg = sanitizeComplianceConfig(
    {
      gstRatePct: 99,
      gstMode: 'igst',
      incomeTaxRatePct: -5,
      defaultTdsOptionId: 'missing_id',
      tdsOptions: [
        { id: 'custom_1', section: '194J', label: 'Custom Prof Fee', ratePct: 7.5 },
        { id: 'custom_1', section: 'DUP', label: 'Duplicate ignored', ratePct: 2 },
        { id: 'custom_2', section: '194O', label: 'Too High Rate', ratePct: 55 },
      ],
      complianceItems: [
        { id: 'c1', label: 'GSTR-9 Annual', frequency: 'Annual', dueDay: 45, enabled: true },
      ],
    },
    'mgr_1'
  );

  assert.equal(cfg.gstRatePct, 28);
  assert.equal(cfg.gstMode, 'igst');
  assert.equal(cfg.incomeTaxRatePct, 0);
  assert.equal(cfg.tdsOptions.length, 2);
  assert.equal(cfg.tdsOptions[1].ratePct, 30);
  assert.equal(cfg.defaultTdsOptionId, 'custom_1');
  assert.equal(cfg.complianceItems[0].dueDay, 31);
});

test('getDefaultBillingTaxRates respects disabled GST and TDS toggles', () => {
  const cfg = createDefaultComplianceConfig('local');
  cfg.gstEnabled = false;
  cfg.tdsEnabled = false;
  const rates = getDefaultBillingTaxRates(cfg);
  assert.equal(rates.gstRatePct, 0);
  assert.equal(rates.tdsRatePct, 0);
  assert.equal(rates.tdsSection, 'Exempt');

  const enabledCfg = createDefaultComplianceConfig('local');
  enabledCfg.defaultTdsOptionId = 'tds_194c_co';
  const enabledRates = getDefaultBillingTaxRates(enabledCfg);
  assert.equal(enabledRates.gstRatePct, 18);
  assert.equal(enabledRates.tdsRatePct, 2);
  assert.equal(enabledRates.tdsSection, '194C');
  assert.equal(findTdsOptionByRate(enabledCfg, 10)?.section, '194J');
});

test('client multi-task categories and default scope helper stay backward compatible', () => {
  const legacyClient: ClientSite = {
    id: 'c1',
    name: 'Legacy Co',
    siteCode: 'LEG-01',
    workCategory: 'Statutory Audit',
    city: 'Mumbai',
    address: 'Fort',
    lat: 19,
    lng: 72,
    geofenceRadiusMeters: 300,
    managerId: 'mgr',
  };
  assert.deepEqual(getClientTaskCategories(legacyClient), ['Statutory Audit']);
  assert.equal(formatClientDefaultScope(legacyClient), 'Statutory Audit');

  const multiClient: ClientSite = {
    ...legacyClient,
    workCategories: ['GST & Tax Filing', 'Statutory Audit', 'MIS & Advisory'],
    agreedAmount: 85000,
  };
  assert.deepEqual(getClientTaskCategories(multiClient), [
    'GST & Tax Filing',
    'Statutory Audit',
    'MIS & Advisory',
  ]);
  assert.equal(
    formatClientDefaultScope(multiClient),
    'GST & Tax Filing, Statutory Audit, MIS & Advisory'
  );
});
