import { DataParseError } from './errors';
import { makeUniqueNames, normalizeColumnNames, sanitizeTableName } from './sqlUtils';
import { buildTypedTable } from './typeInference';
import type { ParsedTable } from './types';

export type JsonFormat = 'array' | 'object-of-arrays' | 'single-object' | 'ndjson';

export interface JsonParseResult {
  tables: ParsedTable[];
  warnings: string[];
  format: JsonFormat;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Nested objects/arrays are preserved as compact JSON text instead of being dropped. */
function normalizeJsonCell(raw: unknown): unknown {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'object') {
    try {
      return JSON.stringify(raw);
    } catch {
      return String(raw);
    }
  }
  return raw;
}

/**
 * Converts an array of JSON values (usually objects) into a typed table.
 * Keys are unioned across all records in first-seen order; missing values
 * become NULL. Arrays of primitives produce a single `value` column.
 */
export function tableFromRecords(rawTableName: string, records: unknown[]): ParsedTable {
  if (records.length === 0) {
    throw new DataParseError('The JSON data is empty — nothing to load.');
  }

  const recordFlags = records.map((record) => isPlainRecord(record));
  const hasRecords = recordFlags.some(Boolean);
  const hasNonRecords = recordFlags.some((flag) => !flag);
  const tableName = sanitizeTableName(rawTableName);

  if (!hasRecords) {
    const values = records.map((record) => normalizeJsonCell(record));
    const typed = buildTypedTable([{ name: 'value', values }]);
    return { name: tableName, columns: typed.columns, rows: typed.rows };
  }

  const unionKeys: string[] = [];
  const seenKeys = new Set<string>();
  for (let index = 0; index < records.length; index += 1) {
    if (!recordFlags[index]) continue;
    const record = records[index] as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        unionKeys.push(key);
      }
    }
  }

  const candidateNames = [...unionKeys, ...(hasNonRecords ? ['value'] : [])];
  if (candidateNames.length === 0) {
    throw new DataParseError('The JSON records have no columns to load.');
  }
  const columnNames = normalizeColumnNames(candidateNames);

  const rawColumns = unionKeys.map((key, columnIndex) => ({
    name: columnNames[columnIndex],
    values: records.map((record, rowIndex) => {
      if (!recordFlags[rowIndex]) return null;
      const object = record as Record<string, unknown>;
      return normalizeJsonCell(Object.prototype.hasOwnProperty.call(object, key) ? object[key] : null);
    }),
  }));

  if (hasNonRecords) {
    rawColumns.push({
      name: columnNames[unionKeys.length],
      values: records.map((record, rowIndex) => (recordFlags[rowIndex] ? null : normalizeJsonCell(record))),
    });
  }

  const typed = buildTypedTable(rawColumns);
  return { name: tableName, columns: typed.columns, rows: typed.rows };
}

function tryParseNdjson(text: string): { records: unknown[]; format: JsonFormat; warnings: string[] } | null {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length < 2) return null;

  try {
    const records = lines.map((line) => JSON.parse(line) as unknown);
    return { records, format: 'ndjson', warnings: ['Detected newline-delimited JSON and parsed it line by line.'] };
  } catch {
    return null;
  }
}

/** Parses JSON text into one or more typed tables. */
export function parseJson(text: string, fileName = 'data.json'): JsonParseResult {
  const source = text.replace(/^\uFEFF/, '').trim();
  if (!source) {
    throw new DataParseError('The JSON file is empty.');
  }

  let value: unknown;
  try {
    value = JSON.parse(source) as unknown;
  } catch (error) {
    const ndjson = tryParseNdjson(source);
    if (ndjson) {
      return {
        tables: [tableFromRecords(sanitizeTableName(fileName), ndjson.records)],
        warnings: ndjson.warnings,
        format: ndjson.format,
      };
    }
    const detail = error instanceof Error ? error.message : 'unknown syntax error';
    throw new DataParseError(`Invalid JSON: ${detail}`);
  }

  const baseName = sanitizeTableName(fileName);

  if (Array.isArray(value)) {
    if (value.length === 0) {
      throw new DataParseError('The JSON array is empty — nothing to load.');
    }
    return { tables: [tableFromRecords(baseName, value)], warnings: [], format: 'array' };
  }

  if (isPlainRecord(value)) {
    const keys = Object.keys(value);
    if (keys.length === 0) {
      throw new DataParseError('The JSON object is empty — nothing to load.');
    }

    if (keys.every((key) => Array.isArray(value[key]))) {
      const warnings: string[] = [];
      const usable: Array<{ name: string; records: unknown[] }> = [];
      for (const key of keys) {
        const items = value[key] as unknown[];
        if (items.length === 0) {
          warnings.push(`Skipped empty JSON array "${key}".`);
          continue;
        }
        usable.push({ name: key, records: items });
      }
      if (usable.length === 0) {
        throw new DataParseError('The JSON object contains only empty arrays — nothing to load.');
      }
      const uniqueNames = makeUniqueNames(usable.map((item) => item.name));
      const tables = usable.map((item, index) => tableFromRecords(uniqueNames[index], item.records));
      return { tables, warnings, format: 'object-of-arrays' };
    }

    return { tables: [tableFromRecords(baseName, [value])], warnings: [], format: 'single-object' };
  }

  throw new DataParseError(
    'Unsupported JSON structure: expected an array of records or an object at the top level.',
  );
}