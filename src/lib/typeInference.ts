import type { ColumnInfo, ColumnType, SqlCell } from './types';

const BOOLEAN_RE = /^(true|false)$/i;
const INTEGER_RE = /^[+-]?(?:0|[1-9]\d*)$/;
const INTEGER_LIKE_RE = /^[+-]?\d+$/;
const REAL_RE = /^[+-]?(?:(?:0|[1-9]\d*)(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
const DATE_RE = /^(\d{4})[-/](\d{2})[-/](\d{2})$/;
const DATETIME_RE =
  /^(\d{4})[-/](\d{2})[-/](\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(?:Z|[+-]\d{2}:?\d{2})?$/i;

/** True for values that should be treated as missing while inferring a type. */
export function isMissingValue(raw: unknown): boolean {
  if (raw === null || raw === undefined) return true;
  if (typeof raw === 'string' && raw.trim() === '') return true;
  return false;
}

/** Converts any raw cell into the string form used for type inference. */
function toInferenceString(raw: unknown): string {
  if (typeof raw === 'string') return raw.trim();
  if (typeof raw === 'number' || typeof raw === 'bigint') return String(raw);
  if (typeof raw === 'boolean') return raw ? 'true' : 'false';
  if (raw instanceof Date) return raw.toISOString();
  try {
    return JSON.stringify(raw);
  } catch {
    return String(raw);
  }
}

function isValidYmd(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(0, 0, 0, 0);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function isDateString(value: string): boolean {
  const match = DATE_RE.exec(value);
  if (!match) return false;
  return isValidYmd(Number(match[1]), Number(match[2]), Number(match[3]));
}

function isDateTimeString(value: string): boolean {
  const match = DATETIME_RE.exec(value);
  if (!match) return false;
  const [, y, mo, d, h, mi, s = '0'] = match;
  if (!isValidYmd(Number(y), Number(mo), Number(d))) return false;
  return Number(h) <= 23 && Number(mi) <= 59 && Number(s) <= 59;
}

/**
 * Infers a SQLite-friendly logical type from a column of raw values.
 *
 * Leading-zero codes such as ZIP codes ("00123"), huge integers beyond
 * Number.MAX_SAFE_INTEGER, and mixed columns deliberately fall back to TEXT so
 * nothing is silently corrupted.
 */
export function inferColumnType(values: readonly unknown[]): ColumnType {
  const cleaned: string[] = [];
  for (const raw of values) {
    if (isMissingValue(raw)) continue;
    cleaned.push(toInferenceString(raw));
  }

  if (cleaned.length === 0) return 'TEXT';

  if (cleaned.every((value) => BOOLEAN_RE.test(value))) return 'BOOLEAN';

  if (cleaned.every((value) => INTEGER_LIKE_RE.test(value))) {
    const allSafeIntegers =
      cleaned.every((value) => INTEGER_RE.test(value)) &&
      cleaned.every((value) => Number.isSafeInteger(Number(value)));
    return allSafeIntegers ? 'INTEGER' : 'TEXT';
  }

  if (cleaned.every((value) => REAL_RE.test(value) && Number.isFinite(Number(value)))) {
    return 'REAL';
  }

  if (cleaned.every((value) => isDateString(value))) return 'DATE';

  if (cleaned.every((value) => isDateString(value) || isDateTimeString(value))) {
    return 'DATETIME';
  }

  return 'TEXT';
}

/** Coerces a raw value to a value sql.js can bind, following the column type. */
export function coerceValue(raw: unknown, type: ColumnType): SqlCell {
  if (raw === null || raw === undefined) return null;

  if (type === 'TEXT') {
    if (typeof raw === 'string') return raw;
    if (typeof raw === 'boolean') return raw ? 'true' : 'false';
    if (typeof raw === 'number' || typeof raw === 'bigint') return String(raw);
    if (raw instanceof Date) return raw.toISOString();
    try {
      return JSON.stringify(raw);
    } catch {
      return String(raw);
    }
  }

  if (type === 'BOOLEAN') {
    if (typeof raw === 'boolean') return raw ? 1 : 0;
    if (typeof raw === 'number') return raw ? 1 : 0;
    const value = String(raw).trim().toLowerCase();
    if (value === 'true' || value === '1' || value === 'yes') return 1;
    if (value === 'false' || value === '0' || value === 'no') return 0;
    return null;
  }

  if (type === 'INTEGER' || type === 'REAL') {
    if (typeof raw === 'boolean') return raw ? 1 : 0;
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
    const text = String(raw).trim();
    if (text === '') return null;
    const numeric = Number(text);
    if (!Number.isFinite(numeric)) return null;
    return type === 'INTEGER' ? Math.trunc(numeric) : numeric;
  }

  // DATE / DATETIME stay as ISO-like text so SQLite's date functions work on them.
  if (typeof raw === 'string') return raw.trim() === '' ? null : raw;
  if (raw instanceof Date) return raw.toISOString();
  if (typeof raw === 'boolean' || typeof raw === 'number') return String(raw);
  try {
    return JSON.stringify(raw);
  } catch {
    return String(raw);
  }
}

/** Builds a ColumnInfo from raw values and the inferred type. */
export function describeColumn(name: string, rawValues: readonly unknown[]): ColumnInfo {
  const type = inferColumnType(rawValues);
  const nullable = rawValues.some((value) => isMissingValue(value));
  return { name, type, nullable };
}

/** Builds all ColumnInfo objects plus coerced rows for a raw columnar table. */
export function buildTypedTable(
  rawColumns: Array<{ name: string; values: unknown[] }>,
): { columns: ColumnInfo[]; rows: SqlCell[][] } {
  const columns = rawColumns.map((column) => describeColumn(column.name, column.values));
  const rowCount = rawColumns.reduce((max, column) => Math.max(max, column.values.length), 0);
  const rows: SqlCell[][] = [];

  for (let rowIndex = 0; rowIndex < rowCount; rowIndex += 1) {
    rows.push(rawColumns.map((column, columnIndex) => coerceValue(column.values[rowIndex], columns[columnIndex].type)));
  }

  return { columns, rows };
}