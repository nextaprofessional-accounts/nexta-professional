export type AppThemeId =
  | 'emerald-ledger'
  | 'midnight-obsidian'
  | 'sovereign-indigo'
  | 'heritage-bronze';

export interface AppThemeChartColors {
  primary: string;
  secondary: string;
  tertiary: string;
  positive: string;
  warning: string;
  grid: string;
  axis: string;
  tooltipBg: string;
  tooltipBorder: string;
  tooltipText: string;
}

export interface AppThemePreset {
  id: AppThemeId;
  name: string;
  shortName: string;
  description: string;
  mode: 'light' | 'dark';
  swatches: {
    sidebar: string;
    canvas: string;
    surface: string;
    accent: string;
  };
  chart: AppThemeChartColors;
}

export const THEME_STORAGE_KEY = 'nexta_app_theme_v1';
export const DEFAULT_THEME_ID: AppThemeId = 'emerald-ledger';

export const THEME_PRESETS: AppThemePreset[] = [
  {
    id: 'emerald-ledger',
    name: 'Emerald Ledger',
    shortName: 'Emerald',
    description:
      'Deep pine executive sidebar, warm alabaster canvas, and forest emerald accents.',
    mode: 'light',
    swatches: {
      sidebar: '#0F241D',
      canvas: '#F4F3EE',
      surface: '#FFFFFF',
      accent: '#047857',
    },
    chart: {
      primary: '#047857',
      secondary: '#0F241D',
      tertiary: '#B45309',
      positive: '#059669',
      warning: '#D97706',
      grid: '#E5E2DC',
      axis: '#52525B',
      tooltipBg: '#FFFFFF',
      tooltipBorder: '#E5E2DC',
      tooltipText: '#18181B',
    },
  },
  {
    id: 'midnight-obsidian',
    name: 'Midnight Obsidian',
    shortName: 'Midnight',
    description:
      'Low-glare deep obsidian surfaces with crisp slate hierarchy and luminous teal highlights.',
    mode: 'dark',
    swatches: {
      sidebar: '#090E17',
      canvas: '#0D131F',
      surface: '#141C2B',
      accent: '#14B8A6',
    },
    chart: {
      primary: '#14B8A6',
      secondary: '#64748B',
      tertiary: '#F59E0B',
      positive: '#34D399',
      warning: '#FBBF24',
      grid: '#1E293B',
      axis: '#94A3B8',
      tooltipBg: '#0F172A',
      tooltipBorder: '#334155',
      tooltipText: '#F1F5F9',
    },
  },
  {
    id: 'sovereign-indigo',
    name: 'Sovereign Indigo',
    shortName: 'Indigo',
    description:
      'Midnight indigo partner sidebar paired with cool pearl workspace cards and royal indigo accents.',
    mode: 'light',
    swatches: {
      sidebar: '#17153B',
      canvas: '#F4F5FA',
      surface: '#FFFFFF',
      accent: '#4338CA',
    },
    chart: {
      primary: '#4338CA',
      secondary: '#17153B',
      tertiary: '#D97706',
      positive: '#059669',
      warning: '#D97706',
      grid: '#E2E5F0',
      axis: '#475569',
      tooltipBg: '#FFFFFF',
      tooltipBorder: '#E2E5F0',
      tooltipText: '#0F172A',
    },
  },
  {
    id: 'heritage-bronze',
    name: 'Heritage Espresso',
    shortName: 'Espresso',
    description:
      'Rich espresso sidebar, warm parchment linen canvas, and burnished bronze highlights.',
    mode: 'light',
    swatches: {
      sidebar: '#1C1815',
      canvas: '#F6F3EE',
      surface: '#FFFDF9',
      accent: '#B45309',
    },
    chart: {
      primary: '#B45309',
      secondary: '#292524',
      tertiary: '#0F766E',
      positive: '#15803D',
      warning: '#D97706',
      grid: '#E7E0D6',
      axis: '#57534E',
      tooltipBg: '#FFFDF9',
      tooltipBorder: '#E7E0D6',
      tooltipText: '#1C1917',
    },
  },
];

const VALID_THEME_IDS = new Set<string>(THEME_PRESETS.map((t) => t.id));

export function isValidThemeId(value: unknown): value is AppThemeId {
  return typeof value === 'string' && VALID_THEME_IDS.has(value);
}

export function getThemeById(themeId?: string | null): AppThemePreset {
  if (isValidThemeId(themeId)) {
    return (
      THEME_PRESETS.find((t) => t.id === themeId) || THEME_PRESETS[0]
    );
  }
  return THEME_PRESETS[0];
}

export function isDarkTheme(themeId?: string | null): boolean {
  return getThemeById(themeId).mode === 'dark';
}

export function readStoredThemeId(
  storage?: Pick<Storage, 'getItem'> | null
): AppThemeId {
  try {
    const raw = storage?.getItem(THEME_STORAGE_KEY);
    return isValidThemeId(raw) ? raw : DEFAULT_THEME_ID;
  } catch {
    return DEFAULT_THEME_ID;
  }
}

export function persistThemeId(
  themeId: AppThemeId,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  try {
    storage?.setItem(THEME_STORAGE_KEY, themeId);
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}

export function applyThemeToDocument(
  themeId: AppThemeId,
  root: HTMLElement | null = typeof document !== 'undefined'
    ? document.documentElement
    : null
): AppThemePreset {
  const preset = getThemeById(themeId);
  if (root) {
    root.dataset.theme = preset.id;
    root.classList.toggle('dark', preset.mode === 'dark');
    root.style.colorScheme = preset.mode;
  }
  return preset;
}
