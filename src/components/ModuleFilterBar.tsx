import { ReactNode } from 'react';
import { Calendar, RotateCcw, Search, X } from 'lucide-react';
import {
  DatePreset,
  DateRangeFilter,
  DEFAULT_DATE_RANGE_FILTER,
  getPresetDateRange,
  hasActiveDateOrSearch,
} from '../utils/filters';

interface ModuleFilterBarProps {
  value: DateRangeFilter;
  onChange: (next: DateRangeFilter) => void;
  searchPlaceholder?: string;
  dateLabel?: string;
  resultCount?: number;
  totalCount?: number;
  resultLabel?: string;
  extraControls?: ReactNode;
  onResetExtra?: () => void;
  hasExtraActive?: boolean;
  testIdPrefix?: string;
}

const PRESET_OPTIONS: Array<{ id: Exclude<DatePreset, 'custom'>; label: string }> = [
  { id: 'all', label: 'All Dates' },
  { id: 'today', label: 'Today' },
  { id: 'last7', label: 'Last 7 Days' },
  { id: 'thisMonth', label: 'This Month' },
  { id: 'prevMonth', label: 'Prev Month' },
];

export function ModuleFilterBar({
  value,
  onChange,
  searchPlaceholder = 'Search records by name, client, code, or notes...',
  dateLabel = 'Date Range',
  resultCount,
  totalCount,
  resultLabel = 'records',
  extraControls,
  onResetExtra,
  hasExtraActive = false,
  testIdPrefix = 'module',
}: ModuleFilterBarProps) {
  const active = hasActiveDateOrSearch(value) || hasExtraActive;

  const handlePreset = (preset: Exclude<DatePreset, 'custom'>) => {
    const range = getPresetDateRange(preset);
    onChange({
      ...value,
      preset,
      fromDate: range.fromDate,
      toDate: range.toDate,
    });
  };

  const handleReset = () => {
    onChange(DEFAULT_DATE_RANGE_FILTER);
    onResetExtra?.();
  };

  return (
    <section
      aria-label="Search and date range filters"
      className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_1px_3px_rgba(15,23,42,0.03)] rounded-2xl p-4 sm:p-5 space-y-4"
    >
      {/* Top Row: Search + Quick Date Presets */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={value.search}
            onChange={(e) => onChange({ ...value, search: e.target.value })}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            data-testid={`${testIdPrefix}-search-input`}
            className="w-full h-10 pl-10 pr-9 text-sm text-slate-800 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-xl focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 transition-colors"
          />
          {value.search && (
            <button
              type="button"
              onClick={() => onChange({ ...value, search: '' })}
              aria-label="Clear search query"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 rounded-md"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Date Preset Segmented Switch */}
        <div
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100/80 dark:bg-slate-800/80 border border-slate-200/70 rounded-xl shrink-0"
          role="group"
          aria-label="Quick date presets"
        >
          {PRESET_OPTIONS.map((opt) => {
            const isSelected = value.preset === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`${testIdPrefix}-preset-${opt.id}`}
                onClick={() => handlePreset(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  isSelected
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Second Row: Explicit From/To Date Pickers + Optional Extra Filters + Result Count */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800/80">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
            <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
            <span>{dateLabel}:</span>
          </div>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span>From</span>
            <input
              type="date"
              value={value.fromDate}
              onChange={(e) =>
                onChange({
                  ...value,
                  fromDate: e.target.value,
                  preset: e.target.value || value.toDate ? 'custom' : 'all',
                })
              }
              aria-label={`${dateLabel} from`}
              data-testid={`${testIdPrefix}-from-date`}
              className="h-9 px-2.5 text-xs font-mono text-slate-800 dark:text-slate-200 bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500"
            />
          </label>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span>To</span>
            <input
              type="date"
              value={value.toDate}
              onChange={(e) =>
                onChange({
                  ...value,
                  toDate: e.target.value,
                  preset: value.fromDate || e.target.value ? 'custom' : 'all',
                })
              }
              aria-label={`${dateLabel} to`}
              data-testid={`${testIdPrefix}-to-date`}
              className="h-9 px-2.5 text-xs font-mono text-slate-800 dark:text-slate-200 bg-slate-50/70 dark:bg-slate-800/55 border border-slate-200 dark:border-slate-800 rounded-lg focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500"
            />
          </label>

          {extraControls && (
            <div className="flex flex-wrap items-center gap-2 pl-1">
              {extraControls}
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 ml-auto">
          {typeof resultCount === 'number' && typeof totalCount === 'number' && (
            <span
              data-testid={`${testIdPrefix}-result-count`}
              className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums"
            >
              Showing <strong className="text-slate-800 dark:text-slate-200">{resultCount}</strong> of{' '}
              {totalCount} {resultLabel}
            </span>
          )}
          {active && (
            <button
              type="button"
              onClick={handleReset}
              data-testid={`${testIdPrefix}-reset-filters`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-300 hover:text-blue-900 bg-blue-50/80 hover:bg-blue-100/70 rounded-lg transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Filters
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
