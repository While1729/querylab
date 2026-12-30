import type { QueryResultSet, SqlCell } from './types';

export type ExportFormat = 'csv' | 'json' | 'markdown';

export interface MarkdownReportMeta {
  title?: string;
  generatedAt?: Date | string;
  elapsedMs?: number;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** Stable UTC timestamp, e.g. 2026-12-20 09:41:07 UTC. */
export function formatUtcTimestamp(date: Date): string {
  return (
    `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())} ` +
    `${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}:${pad2(date.getUTCSeconds())} UTC`
  );
}

/** Compact timestamp for download file names. */
export function formatFileStamp(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}-` +
    `${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}`
  );
}

export function exportFileName(format: ExportFormat, date: Date = new Date(), prefix = 'querylab-result'): string {
  const extension = format === 'markdown' ? 'md' : format;
  return `${prefix}-${formatFileStamp(date)}.${extension}`;
}

function csvCell(value: SqlCell, delimiter: string): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (text.includes('"') || text.includes(delimiter) || text.includes('\n') || text.includes('\r')) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/** RFC 4180 CSV with CRLF line endings; NULL becomes an empty cell. */
export function toCsv(result: QueryResultSet, options: { bom?: boolean; delimiter?: string } = {}): string {
  const delimiter = options.delimiter ?? ',';
  const lines: string[] = [result.columns.map((column) => csvCell(column, delimiter)).join(delimiter)];
  for (const row of result.rows) {
    lines.push(row.map((cell) => csvCell(cell, delimiter)).join(delimiter));
  }
  const body = `${lines.join('\r\n')}\r\n`;
  return options.bom ? `\uFEFF${body}` : body;
}

/** Column names made unique for object-style JSON exports (id, id -> id, id_2). */
export function uniqueColumnNames(columns: string[]): string[] {
  const used = new Set<string>();
  return columns.map((column, index) => {
    const base = column || `column_${index + 1}`;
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

/** Array-of-objects JSON; NULL is preserved as null. */
export function toJson(result: QueryResultSet): string {
  const keys = uniqueColumnNames(result.columns);
  const records = result.rows.map((row) => {
    const record: Record<string, SqlCell> = {};
    keys.forEach((key, index) => {
      record[key] = row[index] ?? null;
    });
    return record;
  });
  return `${JSON.stringify(records, null, 2)}\n`;
}

function markdownCell(value: SqlCell): string {
  if (value === null || value === undefined) return 'NULL';
  return String(value)
    .replace(/\|/g, '\\|')
    .replace(/\r\n|\r|\n/g, '<br>');
}

function sqlFence(sql: string): string {
  const longestRun = Math.max(0, ...(sql.match(/`+/g) ?? []).map((run) => run.length));
  return '`'.repeat(Math.max(3, longestRun + 1));
}

function normalizeDate(value: Date | string | undefined): Date {
  if (value instanceof Date) return value;
  if (typeof value === 'string') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

/**
 * Human-readable Markdown report containing execution metadata, the SQL that
 * produced the result, and a GitHub-flavoured Markdown table.
 */
export function toMarkdownReport(result: QueryResultSet, meta: MarkdownReportMeta = {}): string {
  const title = meta.title ?? 'QueryLab Query Report';
  const generatedAt = formatUtcTimestamp(normalizeDate(meta.generatedAt));
  const fence = sqlFence(result.statement || '');
  const numericColumns = new Set(
    result.columns
      .map((_, index) => index)
      .filter((index) => result.columnTypes[index] === 'number'),
  );

  const lines: string[] = [];
  lines.push(`# ${title}`, '');
  lines.push('> Generated locally with QueryLab. The source data never left the browser.', '');
  lines.push(`- **Generated:** ${generatedAt}`);
  lines.push(
    `- **Rows:** ${result.rowCount.toLocaleString('en-US')}${result.truncated ? ' (truncated; more rows exist)' : ''}`,
  );
  lines.push(`- **Columns:** ${result.columns.length}`);
  if (typeof meta.elapsedMs === 'number') {
    lines.push(`- **Execution time:** ${meta.elapsedMs.toFixed(2)} ms`);
  }
  lines.push('');
  lines.push('## SQL', '');
  lines.push(`${fence}sql`);
  lines.push(result.statement.trim());
  lines.push(fence, '');
  lines.push('## Results', '');

  if (result.columns.length === 0) {
    lines.push(result.message || '_Statement executed without a result set._');
    return `${lines.join('\n')}\n`;
  }

  const header = `| ${result.columns.map((column) => markdownCell(column)).join(' | ')} |`;
  const divider = `| ${result.columns
    .map((_, index) => (numericColumns.has(index) ? '---:' : ':---'))
    .join(' | ')} |`;
  lines.push(header, divider);

  if (result.rows.length === 0) {
    lines.push(`| ${result.columns.map(() => '').join(' | ')} |`);
  } else {
    for (const row of result.rows) {
      lines.push(`| ${result.columns.map((_, index) => markdownCell(row[index] ?? null)).join(' | ')} |`);
    }
  }

  lines.push('');
  lines.push('_NULL values are rendered as `NULL`._');
  return `${lines.join('\n')}\n`;
}