import type { ColumnType } from './types';

/** Quotes an SQLite identifier (table, column, view). */
export function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

/** Quotes a string literal for SQLite. */
export function quoteLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

/** Turns a file name or free-form label into a tidy snake_case SQL table name. */
export function sanitizeTableName(input: string): string {
  const withoutExtension = input.replace(/\.[^./\\]+$/, '');
  let name = withoutExtension
    .normalize('NFKC')
    .trim()
    .replace(/[^\p{L}\p{N}_]+/gu, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();

  if (!name) name = 'table';
  if (/^\p{N}/u.test(name)) name = `t_${name}`;
  if (name.length > 64) name = name.slice(0, 64).replace(/_+$/g, '');
  return name || 'table';
}

/** Makes column names non-empty and unique (case-insensitively). */
export function normalizeColumnNames(rawNames: string[]): string[] {
  const used = new Set<string>();
  return rawNames.map((raw, index) => {
    const base = (raw ?? '').replace(/^\uFEFF/, '').trim() || `column_${index + 1}`;
    let candidate = base;
    let suffix = 2;
    while (used.has(candidate.toLowerCase())) {
      candidate = `${base}_${suffix}`;
      suffix += 1;
    }
    used.add(candidate.toLowerCase());
    return candidate;
  });
}

/** Makes a list of table names unique while keeping their order. */
export function makeUniqueNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((raw) => {
    const base = sanitizeTableName(raw);
    let candidate = base;
    let suffix = 2;
    while (used.has(candidate.toLowerCase())) {
      candidate = `${base}_${suffix}`;
      suffix += 1;
    }
    used.add(candidate.toLowerCase());
    return candidate;
  });
}

/** Maps any declared SQLite type (from PRAGMA table_info) to QueryLab's display types. */
export function normalizeDeclaredType(declared: string | null | undefined): ColumnType {
  const value = (declared ?? '').toUpperCase().trim();
  if (!value) return 'TEXT';
  if (value.includes('BOOL')) return 'BOOLEAN';
  if (value.includes('DATETIME') || value.includes('TIMESTAMP')) return 'DATETIME';
  if (value.includes('DATE')) return 'DATE';
  if (value.includes('INT')) return 'INTEGER';
  if (value.includes('REAL') || value.includes('FLOA') || value.includes('DOUB') || value.includes('NUM') || value.includes('DEC')) {
    return 'REAL';
  }
  return 'TEXT';
}

/** A forgiving preview query that works for tables and views alike. */
export function buildPreviewQuery(tableName: string, limit = 100): string {
  return `SELECT *\nFROM ${quoteIdent(tableName)}\nLIMIT ${limit};`;
}

export function buildCountQuery(tableName: string): string {
  return `SELECT COUNT(*) AS row_count\nFROM ${quoteIdent(tableName)};`;
}