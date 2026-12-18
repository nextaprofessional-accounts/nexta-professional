export type DatePreset = 'all' | 'today' | 'last7' | 'thisMonth' | 'prevMonth' | 'custom';

export interface DateRangeFilter {
  search: string;
  fromDate: string; // YYYY-MM-DD or ''
  toDate: string;   // YYYY-MM-DD or ''
  preset: DatePreset;
}

export const DEFAULT_DATE_RANGE_FILTER: DateRangeFilter = {
  search: '',
  fromDate: '',
  toDate: '',
  preset: 'all',
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Extracts a YYYY-MM-DD prefix from ISO date or timestamp strings.
 * Returns '' if the value cannot be normalized to a calendar date.
 */
export function normalizeDateKey(raw: string | undefined | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(trimmed);
  if (match) return match[1];
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return '';
  return formatIsoDate(parsed);
}

/**
 * Checks whether a record's date string falls inclusively within [fromDate, toDate].
 * Empty bounds act as open bounds. If both bounds are empty, all records pass.
 */
export function isDateInRange(
  recordDate: string | undefined | null,
  fromDate: string,
  toDate: string
): boolean {
  const from = normalizeDateKey(fromDate);
  const to = normalizeDateKey(toDate);
  if (!from && !to) return true;
  const key = normalizeDateKey(recordDate);
  if (!key) return false;
  if (from && key < from) return false;
  if (to && key > to) return false;
  return true;
}

/**
 * Returns inclusive YYYY-MM-DD bounds for a quick date preset relative to referenceDate.
 */
export function getPresetDateRange(
  preset: Exclude<DatePreset, 'custom'>,
  referenceDate: Date = new Date()
): { fromDate: string; toDate: string } {
  if (preset === 'all') {
    return { fromDate: '', toDate: '' };
  }

  const ref = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const todayStr = formatIsoDate(ref);

  if (preset === 'today') {
    return { fromDate: todayStr, toDate: todayStr };
  }

  if (preset === 'last7') {
    const start = new Date(ref);
    start.setDate(start.getDate() - 6);
    return { fromDate: formatIsoDate(start), toDate: todayStr };
  }

  if (preset === 'thisMonth') {
    const first = new Date(ref.getFullYear(), ref.getMonth(), 1);
    const last = new Date(ref.getFullYear(), ref.getMonth() + 1, 0);
    return { fromDate: formatIsoDate(first), toDate: formatIsoDate(last) };
  }

  // prevMonth
  const prevFirst = new Date(ref.getFullYear(), ref.getMonth() - 1, 1);
  const prevLast = new Date(ref.getFullYear(), ref.getMonth(), 0);
  return { fromDate: formatIsoDate(prevFirst), toDate: formatIsoDate(prevLast) };
}

/**
 * Case-insensitive multi-term search across an array of candidate field values.
 * Every whitespace-separated token in query must appear in at least one field.
 */
export function matchesSearch(
  query: string,
  fields: Array<string | number | undefined | null>
): boolean {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return true;
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;

  const haystack = fields
    .filter((f): f is string | number => f !== undefined && f !== null && f !== '')
    .map((f) => String(f).toLowerCase())
    .join(' ');

  return tokens.every((token) => haystack.includes(token));
}

export function hasActiveDateOrSearch(filter: DateRangeFilter): boolean {
  return Boolean(filter.search.trim() || filter.fromDate || filter.toDate);
}
