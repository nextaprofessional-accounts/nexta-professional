import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_THEME_ID,
  THEME_PRESETS,
  THEME_STORAGE_KEY,
  getThemeById,
  isDarkTheme,
  isValidThemeId,
  persistThemeId,
  readStoredThemeId,
} from './theme';

test('default theme is emerald-ledger and all 4 curated presets are valid', () => {
  assert.equal(DEFAULT_THEME_ID, 'emerald-ledger');
  assert.equal(THEME_PRESETS.length, 4);

  const hexRegex = /^#[0-9A-Fa-f]{6}$/;
  for (const preset of THEME_PRESETS) {
    assert.ok(preset.name.length > 0);
    assert.ok(preset.description.length > 0);
    assert.match(preset.swatches.sidebar, hexRegex);
    assert.match(preset.swatches.canvas, hexRegex);
    assert.match(preset.swatches.surface, hexRegex);
    assert.match(preset.swatches.accent, hexRegex);
    assert.match(preset.chart.primary, hexRegex);
    assert.match(preset.chart.secondary, hexRegex);
    assert.match(preset.chart.grid, hexRegex);
    assert.match(preset.chart.axis, hexRegex);
  }
});

test('getThemeById resolves known themes and safely falls back to default', () => {
  assert.equal(getThemeById('midnight-obsidian').id, 'midnight-obsidian');
  assert.equal(getThemeById('sovereign-indigo').id, 'sovereign-indigo');
  assert.equal(getThemeById('heritage-bronze').id, 'heritage-bronze');
  assert.equal(getThemeById('unknown-theme').id, DEFAULT_THEME_ID);
  assert.equal(getThemeById(null).id, DEFAULT_THEME_ID);
  assert.equal(isValidThemeId('emerald-ledger'), true);
  assert.equal(isValidThemeId('neon-slop'), false);
});

test('isDarkTheme identifies dark vs light presets accurately', () => {
  assert.equal(isDarkTheme('midnight-obsidian'), true);
  assert.equal(isDarkTheme('emerald-ledger'), false);
  assert.equal(isDarkTheme('sovereign-indigo'), false);
  assert.equal(isDarkTheme('heritage-bronze'), false);
});

test('readStoredThemeId and persistThemeId round-trip cleanly', () => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, val: string) => {
      store.set(key, val);
    },
  };

  assert.equal(readStoredThemeId(mockStorage), DEFAULT_THEME_ID);

  persistThemeId('midnight-obsidian', mockStorage);
  assert.equal(store.get(THEME_STORAGE_KEY), 'midnight-obsidian');
  assert.equal(readStoredThemeId(mockStorage), 'midnight-obsidian');

  store.set(THEME_STORAGE_KEY, 'corrupted-value');
  assert.equal(readStoredThemeId(mockStorage), DEFAULT_THEME_ID);
});
