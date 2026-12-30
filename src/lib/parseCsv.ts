import { DataParseError } from './errors';
import { normalizeColumnNames, sanitizeTableName } from './sqlUtils';
import { buildTypedTable } from './typeInference';
import type { ParsedTable } from './types';

export type CsvDelimiter = ',' | '\t' | ';';

export interface CsvParseResult {
  table: ParsedTable;
  delimiter: CsvDelimiter;
  warnings: string[];
}

export interface CsvParseOptions {
  tableName?: string;
  delimiter?: CsvDelimiter;
}

const CANDIDATE_DELIMITERS: CsvDelimiter[] = [',', ';', '\t'];

export function delimiterLabel(delimiter: CsvDelimiter): string {
  if (delimiter === '\t') return 'tab';
  if (delimiter === ';') return 'semicolon';
  return 'comma';
}

/** Counts delimiter candidates outside quotes on the header line. */
export function detectDelimiter(text: string): CsvDelimiter {
  const source = text.replace(/^\uFEFF/, '');
  const counts: Record<CsvDelimiter, number> = { ',': 0, ';': 0, '\t': 0 };
  let inQuotes = false;
  let sawContent = false;

  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (inQuotes) {
      if (ch === '"') {
        if (source[i + 1] === '"') i += 1;
        else inQuotes = false;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      sawContent = true;
      continue;
    }
    if (ch === '\n' || ch === '\r') {
      if (sawContent) break;
      continue;
    }
    if (ch === ',' || ch === ';' || ch === '\t') {
      counts[ch] += 1;
      sawContent = true;
    } else if (ch !== ' ') {
      sawContent = true;
    }
  }

  let best: CsvDelimiter = ',';
  let bestCount = 0;
  for (const delimiter of CANDIDATE_DELIMITERS) {
    if (counts[delimiter] > bestCount) {
      best = delimiter;
      bestCount = counts[delimiter];
    }
  }
  return best;
}

interface RowParseResult {
  rows: string[][];
  unclosedQuote: boolean;
}

function parseDelimitedRows(text: string, delimiter: CsvDelimiter): RowParseResult {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let fieldWasQuoted = false;
  let i = 0;

  const pushField = () => {
    row.push(field);
    field = '';
    fieldWasQuoted = false;
  };

  const pushRow = () => {
    pushField();
    rows.push(row);
    row = [];
  };

  while (i < text.length) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      if (ch === '\r') {
        field += '\n';
        i += text[i + 1] === '\n' ? 2 : 1;
        continue;
      }
      field += ch;
      i += 1;
      continue;
    }

    if (ch === '"' && field.length === 0 && !fieldWasQuoted) {
      inQuotes = true;
      fieldWasQuoted = true;
      i += 1;
      continue;
    }

    if (ch === delimiter) {
      pushField();
      i += 1;
      continue;
    }

    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      pushRow();
      i += 1;
      continue;
    }

    field += ch;
    i += 1;
  }

  const unclosedQuote = inQuotes;
  if (field.length > 0 || row.length > 0 || fieldWasQuoted) {
    pushRow();
  }

  return { rows, unclosedQuote };
}

/**
 * Parses CSV / TSV text (RFC 4180-style) into a typed table.
 * Tolerates BOMs, CRLF, blank lines, short rows, extra fields, and unclosed
 * quotes instead of crashing on messy real-world exports.
 */
export function parseCsv(text: string, options: CsvParseOptions = {}): CsvParseResult {
  const source = text.replace(/^\uFEFF/, '');
  if (source.trim() === '') {
    throw new DataParseError('The CSV file is empty or contains only whitespace.');
  }

  const delimiter = options.delimiter ?? detectDelimiter(source);
  const parsed = parseDelimitedRows(source, delimiter);
  const warnings: string[] = [];

  if (parsed.unclosedQuote) {
    warnings.push('An unclosed quote was found; the last field was closed at end of file.');
  }

  const nonBlankRows = parsed.rows.filter((row) => row.some((cell) => cell.trim() !== ''));
  if (nonBlankRows.length === 0) {
    throw new DataParseError('The CSV file has no header row.');
  }

  const rawHeader = nonBlankRows[0];
  const dataRows = nonBlankRows.slice(1);
  const headerWidth = rawHeader.length;
  const dataWidth = dataRows.reduce((max, row) => Math.max(max, row.length), 0);
  const width = Math.max(headerWidth, dataWidth);

  if (width === 0) {
    throw new DataParseError('The CSV file has no columns.');
  }

  const extendedHeader = [...rawHeader];
  if (width > headerWidth) {
    for (let i = headerWidth; i < width; i += 1) extendedHeader.push('');
    warnings.push(
      `Found ${width - headerWidth} extra field(s) beyond the header row; generated column name(s) for them.`,
    );
  }

  const columns = normalizeColumnNames(extendedHeader);

  let shortRows = 0;
  const normalizedRows = dataRows.map((row) => {
    if (row.length < width) {
      shortRows += 1;
      return [...row, ...Array.from({ length: width - row.length }, () => '')];
    }
    return row;
  });
  if (shortRows > 0) {
    warnings.push(`Padded ${shortRows} short row(s) with empty values.`);
  }

  const rawColumns = columns.map((name, columnIndex) => ({
    name,
    values: normalizedRows.map((row) => {
      const cell = row[columnIndex] ?? '';
      // Blank CSV cells become SQL NULL; quoted empty strings are indistinguishable here.
      return cell.trim() === '' ? null : cell;
    }),
  }));

  const typed = buildTypedTable(rawColumns);
  const table: ParsedTable = {
    name: sanitizeTableName(options.tableName ?? 'data'),
    columns: typed.columns,
    rows: typed.rows,
  };

  return { table, delimiter, warnings };
}

/** Convenience wrapper that picks a delimiter from the file extension. */
export function parseCsvFile(text: string, fileName: string): CsvParseResult {
  const isTsv = /\.(tsv|tab)$/i.test(fileName);
  return parseCsv(text, {
    tableName: sanitizeTableName(fileName),
    delimiter: isTsv ? '\t' : undefined,
  });
}