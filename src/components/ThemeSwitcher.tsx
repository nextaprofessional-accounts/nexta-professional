import { Check, Moon, Palette, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { AppThemeId, THEME_PRESETS } from '../utils/theme';

interface ThemeSwitcherProps {
  variant: 'sidebar' | 'gallery';
  onSelectTheme?: (themeId: AppThemeId, themeName: string) => void;
}

export function ThemeSwitcher({ variant, onSelectTheme }: ThemeSwitcherProps) {
  const { themeId, theme, setThemeId } = useTheme();

  const handleSelect = (id: AppThemeId, name: string) => {
    setThemeId(id);
    onSelectTheme?.(id, name);
  };

  if (variant === 'sidebar') {
    return (
      <div
        className="px-4 py-3 border-t"
        style={{ borderColor: 'var(--app-sidebar-border)' }}
      >
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <span
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide"
            style={{ color: 'var(--app-sidebar-muted)' }}
          >
            <Palette className="w-3.5 h-3.5" />
            Workspace Theme
          </span>
          <span
            className="text-[11px] font-medium truncate"
            style={{ color: 'var(--app-sidebar-text)' }}
          >
            {theme.shortName}
          </span>
        </div>

        <div
          role="group"
          aria-label="Workspace theme presets"
          className="grid grid-cols-2 gap-1.5"
        >
          {THEME_PRESETS.map((preset) => {
            const active = preset.id === themeId;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelect(preset.id, preset.name)}
                aria-label={`Switch theme to ${preset.name}`}
                aria-pressed={active}
                title={`${preset.name} (${preset.mode === 'dark' ? 'Dark' : 'Light'})`}
                className={`group flex items-center gap-2 px-2.5 py-2 rounded-lg border transition-colors whitespace-nowrap ${
                  active
                    ? 'border-white/35 bg-white/12'
                    : 'border-white/10 bg-white/4 hover:bg-white/10 hover:border-white/20'
                }`}
              >
                <span
                  className="w-4 h-4 rounded-full border border-white/25 flex items-center justify-center shrink-0 shadow-xs"
                  style={{
                    background: `linear-gradient(135deg, ${preset.swatches.sidebar} 0%, ${preset.swatches.sidebar} 48%, ${preset.swatches.accent} 52%, ${preset.swatches.accent} 100%)`,
                  }}
                >
                  {active && (
                    <Check className="w-2.5 h-2.5 text-white drop-shadow-xs" />
                  )}
                </span>
                <span
                  className="text-[11px] font-medium leading-none"
                  style={{
                    color: active
                      ? 'var(--app-sidebar-text)'
                      : 'var(--app-sidebar-muted)',
                  }}
                >
                  {preset.shortName}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_3px_rgba(15,23,42,0.03)] rounded-2xl p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Palette className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            Workspace Appearance &amp; Theme
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Choose a visual theme for Nexta Professional. Your selection applies immediately and stays saved on this browser. Printable A4 invoices remain pure white paper.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 shrink-0">
          {theme.mode === 'dark' ? (
            <Moon className="w-3.5 h-3.5 text-blue-500 dark:text-blue-400" />
          ) : (
            <Sun className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          )}
          Active: {theme.name}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {THEME_PRESETS.map((preset) => {
          const active = preset.id === themeId;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleSelect(preset.id, preset.name)}
              aria-pressed={active}
              className={`text-left rounded-2xl border p-4 transition-all space-y-3 ${
                active
                  ? 'border-blue-600 dark:border-blue-400 ring-2 ring-blue-600/20 dark:ring-blue-400/20 bg-blue-50/40 dark:bg-slate-800/80'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              {/* Mini Workspace Wireframe Preview */}
              <div
                className="h-20 rounded-xl overflow-hidden border flex"
                style={{
                  backgroundColor: preset.swatches.canvas,
                  borderColor:
                    preset.mode === 'dark'
                      ? 'rgba(148,163,184,0.2)'
                      : 'rgba(15,23,42,0.1)',
                }}
              >
                <div
                  className="w-9 h-full p-1.5 flex flex-col gap-1.5 shrink-0"
                  style={{ backgroundColor: preset.swatches.sidebar }}
                >
                  <div
                    className="w-3.5 h-3.5 rounded"
                    style={{ backgroundColor: preset.swatches.accent }}
                  />
                  <div className="w-full h-1.5 rounded bg-white/30" />
                  <div className="w-4/5 h-1.5 rounded bg-white/20" />
                  <div className="w-3/4 h-1.5 rounded bg-white/15" />
                </div>
                <div className="flex-1 p-2 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <div
                      className="h-2 w-14 rounded"
                      style={{
                        backgroundColor:
                          preset.mode === 'dark' ? '#cbd5e1' : '#334155',
                        opacity: 0.75,
                      }}
                    />
                    <div
                      className="h-3 w-8 rounded"
                      style={{ backgroundColor: preset.swatches.accent }}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 flex-1">
                    <div
                      className="rounded-md border p-1.5"
                      style={{
                        backgroundColor: preset.swatches.surface,
                        borderColor:
                          preset.mode === 'dark'
                            ? 'rgba(148,163,184,0.16)'
                            : 'rgba(15,23,42,0.08)',
                      }}
                    />
                    <div
                      className="rounded-md border p-1.5"
                      style={{
                        backgroundColor: preset.swatches.surface,
                        borderColor:
                          preset.mode === 'dark'
                            ? 'rgba(148,163,184,0.16)'
                            : 'rgba(15,23,42,0.08)',
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {preset.name}
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {preset.mode === 'dark' ? 'Dark' : 'Light'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {preset.description}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
