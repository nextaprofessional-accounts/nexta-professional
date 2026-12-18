import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getPresetDateRange,
  isDateInRange,
  matchesSearch,
  normalizeDateKey,
  hasActiveDateOrSearch,
  DEFAULT_DATE_RANGE_FILTER,
} from './filters.ts';

describe('Date and Search Filter Utilities', () => {
  it('normalizes YYYY-MM-DD and full ISO timestamps', () => {
    assert.equal(normalizeDateKey('2026-12-08'), '2026-12-08');
    assert.equal(normalizeDateKey('2026-12-08T10:30:00.000Z'), '2026-12-08');
    assert.equal(normalizeDateKey(''), '');
    assert.equal(normalizeDateKey(undefined), '');
  });

  it('checks inclusive date ranges accurately', () => {
    assert.equal(isDateInRange('2026-12-05', '2026-12-01', '2026-12-08'), true);
    assert.equal(isDateInRange('2026-12-01', '2026-12-01', '2026-12-08'), true);
    assert.equal(isDateInRange('2026-12-08', '2026-12-01', '2026-12-08'), true);
    assert.equal(isDateInRange('2026-11-30', '2026-12-01', '2026-12-08'), false);
    assert.equal(isDateInRange('2026-12-09', '2026-12-01', '2026-12-08'), false);
    assert.equal(isDateInRange('2026-11-15', '', ''), true);
    assert.equal(isDateInRange('2026-12-05', '2026-12-01', ''), true);
    assert.equal(isDateInRange('2026-11-28', '2026-12-01', ''), false);
    assert.equal(isDateInRange('', '2026-12-01', '2026-12-08'), false);
  });

  it('computes quick date presets correctly relative to a reference date', () => {
    const ref = new Date(2026, 11, 8); // Dec 8, 2026
    assert.deepEqual(getPresetDateRange('all', ref), { fromDate: '', toDate: '' });
    assert.deepEqual(getPresetDateRange('today', ref), {
      fromDate: '2026-12-08',
      toDate: '2026-12-08',
    });
    assert.deepEqual(getPresetDateRange('last7', ref), {
      fromDate: '2026-12-02',
      toDate: '2026-12-08',
    });
    assert.deepEqual(getPresetDateRange('thisMonth', ref), {
      fromDate: '2026-12-01',
      toDate: '2026-12-31',
    });
    assert.deepEqual(getPresetDateRange('prevMonth', ref), {
      fromDate: '2026-11-01',
      toDate: '2026-11-30',
    });
  });

  it('matches multi-term case-insensitive search across multiple fields', () => {
    const fields = ['NXT-2026-101', 'Meridian Manufacturing Ltd', 'Statutory Audit', 194700];
    assert.equal(matchesSearch('', fields), true);
    assert.equal(matchesSearch('meridian', fields), true);
    assert.equal(matchesSearch('meridian audit', fields), true);
    assert.equal(matchesSearch('NXT-2026 194700', fields), true);
    assert.equal(matchesSearch('meridian gst', fields), false);
  });

  it('detects whether a filter has active criteria', () => {
    assert.equal(hasActiveDateOrSearch(DEFAULT_DATE_RANGE_FILTER), false);
    assert.equal(
      hasActiveDateOrSearch({ ...DEFAULT_DATE_RANGE_FILTER, search: 'audit' }),
      true
    );
    assert.equal(
      hasActiveDateOrSearch({
        ...DEFAULT_DATE_RANGE_FILTER,
        fromDate: '2026-12-01',
        preset: 'custom',
      }),
      true
    );
  });
});
