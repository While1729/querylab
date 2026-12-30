import { describe, expect, it } from 'vitest';
import {
  exportFileName,
  formatFileStamp,
  formatUtcTimestamp,
  toCsv,
  toJson,
  toMarkdownReport,
  uniqueColumnNames,
} from '../export';
import type { QueryResultSet } from '../types';

function makeResult(overrides: Partial<QueryResultSet> = {}): QueryResultSet {
  return {
    statementIndex: 0,
    statement: 'SELECT id, name, note, amount FROM demo ORDER BY id;',
    startLine: 1,
    endLine: 1,
    kind: 'rows',
    columns: ['id', 'name', 'note', 'amount'],
    columnTypes: ['number', 'string', 'string', 'number'],
    rows: [
      [1, 'Ada', 'likes "quotes", commas', 12.5],
      [2, 'Lin', 'line1\nline2 | pipe', null],
    ],
    rowCount: 2,
    truncated: false,
    durationMs: 1.25,
    affectedRows: 0,
    message: '2 row(s) returned.',
    ...overrides,
  };
}

describe('CSV export', () => {
  it('quotes special characters, keeps NULL empty, and uses CRLF', () => {
    const csv = toCsv(makeResult());
    expect(csv).toBe(
      'id,name,note,amount\r\n' +
        '1,Ada,"likes ""quotes"", commas",12.5\r\n' +
        '2,Lin,"line1\nline2 | pipe",\r\n',
    );
  });

  it('supports a UTF-8 BOM, custom delimiters, and empty result sets', () => {
    const withBom = toCsv(makeResult({ rows: [], rowCount: 0 }), { bom: true, delimiter: ';' });
    expect(withBom).toBe('\uFEFFid;name;note;amount\r\n');
  });
});

describe('JSON export', () => {
  it('exports an array of objects with nulls preserved', () => {
    const parsed = JSON.parse(toJson(makeResult()));
    expect(parsed).toEqual([
      { id: 1, name: 'Ada', note: 'likes "quotes", commas', amount: 12.5 },
      { id: 2, name: 'Lin', note: 'line1\nline2 | pipe', amount: null },
    ]);
  });

  it('deduplicates repeated column names', () => {
    expect(uniqueColumnNames(['id', 'id', 'ID', '', 'name'])).toEqual(['id', 'id_2', 'ID_3', 'column_4', 'name']);
    const json = JSON.parse(
      toJson(makeResult({ columns: ['id', 'id'], columnTypes: ['number', 'number'], rows: [[1, 2]] })),
    );
    expect(json).toEqual([{ id: 1, id_2: 2 }]);
  });
});

describe('Markdown report export', () => {
  it('includes metadata, SQL, aligned table, and escaped cells', () => {
    const report = toMarkdownReport(makeResult(), {
      generatedAt: new Date('2026-12-20T09:41:07Z'),
      elapsedMs: 1.254,
      title: 'Monthly Revenue',
    });

    expect(report).toContain('# Monthly Revenue');
    expect(report).toContain('- **Generated:** 2026-12-20 09:41:07 UTC');
    expect(report).toContain('- **Rows:** 2');
    expect(report).toContain('- **Columns:** 4');
    expect(report).toContain('- **Execution time:** 1.25 ms');
    expect(report).toContain('```sql\nSELECT id, name, note, amount FROM demo ORDER BY id;\n```');
    expect(report).toContain('| id | name | note | amount |');
    expect(report).toContain('| ---: | :--- | :--- | ---: |');
    expect(report).toContain('| 2 | Lin | line1<br>line2 \\| pipe | NULL |');
    expect(report).toContain('| 1 | Ada | likes "quotes", commas | 12.5 |');
    expect(report).toContain('_NULL values are rendered as `NULL`._');
  });

  it('notes truncated results, empty rows, and safely fences SQL containing backticks', () => {
    const report = toMarkdownReport(
      makeResult({ rows: [], rowCount: 0, truncated: true, statement: "SELECT '```' AS ticks;" }),
      { generatedAt: '2026-12-20T09:41:07Z' },
    );
    expect(report).toContain('**Rows:** 0 (truncated; more rows exist)');
    expect(report).toContain('````sql');
    expect(report).toContain('|  |  |  |  |');
    expect(report).toContain('# QueryLab Query Report');
  });
});

describe('file name helpers', () => {
  it('formats stable UTC stamps and extensions', () => {
    const date = new Date('2026-12-20T09:41:07Z');
    expect(formatUtcTimestamp(date)).toBe('2026-12-20 09:41:07 UTC');
    expect(formatFileStamp(date)).toBe('20261220-094107');
    expect(exportFileName('csv', date)).toBe('querylab-result-20261220-094107.csv');
    expect(exportFileName('json', date, 'orders')).toBe('orders-20261220-094107.json');
    expect(exportFileName('markdown', date)).toBe('querylab-result-20261220-094107.md');
  });
});