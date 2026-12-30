import { describe, expect, it } from 'vitest';
import { DataParseError } from '../errors';
import { detectDelimiter, parseCsv, parseCsvFile } from '../parseCsv';
import { coerceValue, inferColumnType } from '../typeInference';

describe('inferColumnType', () => {
  it('infers integer, real, boolean, date, datetime, and text', () => {
    expect(inferColumnType(['1', '-2', '+3', '0'])).toBe('INTEGER');
    expect(inferColumnType(['1.5', '2', '.5', '1e3'])).toBe('REAL');
    expect(inferColumnType(['true', 'FALSE', 'True'])).toBe('BOOLEAN');
    expect(inferColumnType([true, false, true])).toBe('BOOLEAN');
    expect(inferColumnType(['2025-01-01', '2025-12-31'])).toBe('DATE');
    expect(inferColumnType(['2025-01-01', '2025-01-02 10:30:00'])).toBe('DATETIME');
    expect(inferColumnType(['2025-01-01T10:30:00Z'])).toBe('DATETIME');
    expect(inferColumnType(['hello', '42'])).toBe('TEXT');
  });

  it('keeps leading-zero codes and unsafe integers as TEXT', () => {
    expect(inferColumnType(['00123', '00456'])).toBe('TEXT');
    expect(inferColumnType(['99999999999999999999', '1'])).toBe('TEXT');
    expect(inferColumnType(['00123', '1.5'])).toBe('TEXT');
  });

  it('rejects impossible dates and empty columns', () => {
    expect(inferColumnType(['2025-02-30'])).toBe('TEXT');
    expect(inferColumnType(['2025-13-01'])).toBe('TEXT');
    expect(inferColumnType([null, '', '   '])).toBe('TEXT');
    expect(inferColumnType([])).toBe('TEXT');
  });

  it('ignores blank values while inferring', () => {
    expect(inferColumnType(['1', '', null, '2'])).toBe('INTEGER');
    expect(inferColumnType([1, null, 2.5])).toBe('REAL');
  });
});

describe('coerceValue', () => {
  it('coerces typed values safely', () => {
    expect(coerceValue('42', 'INTEGER')).toBe(42);
    expect(coerceValue('3.14', 'REAL')).toBe(3.14);
    expect(coerceValue('true', 'BOOLEAN')).toBe(1);
    expect(coerceValue('false', 'BOOLEAN')).toBe(0);
    expect(coerceValue(true, 'BOOLEAN')).toBe(1);
    expect(coerceValue('not-a-number', 'INTEGER')).toBeNull();
    expect(coerceValue('', 'REAL')).toBeNull();
    expect(coerceValue(null, 'TEXT')).toBeNull();
    expect(coerceValue({ a: 1 }, 'TEXT')).toBe('{"a":1}');
  });
});

describe('detectDelimiter', () => {
  it('detects comma, semicolon, and tab', () => {
    expect(detectDelimiter('a,b,c\n1,2,3')).toBe(',');
    expect(detectDelimiter('a;b;c\n1;2;3')).toBe(';');
    expect(detectDelimiter('a\tb\tc\n1\t2\t3')).toBe('\t');
    expect(detectDelimiter('\n"a, b";c\n1;2')).toBe(';');
  });
});

describe('parseCsv', () => {
  it('parses a basic CSV with type inference and NULL blanks', () => {
    const input = [
      'name,age,score,active,joined,zip',
      '"Maya, Chen",31,91.5,true,2025-01-15,00123',
      '"Leo ""The Boss"" Kim",,78,false,2025-02-01,00456',
    ].join('\n');
    const { table, delimiter, warnings } = parseCsv(input, { tableName: 'Customers 2025.csv' });

    expect(delimiter).toBe(',');
    expect(warnings).toEqual([]);
    expect(table.name).toBe('customers_2025');
    expect(table.columns).toEqual([
      { name: 'name', type: 'TEXT', nullable: false },
      { name: 'age', type: 'INTEGER', nullable: true },
      { name: 'score', type: 'REAL', nullable: false },
      { name: 'active', type: 'BOOLEAN', nullable: false },
      { name: 'joined', type: 'DATE', nullable: false },
      { name: 'zip', type: 'TEXT', nullable: false },
    ]);
    expect(table.rows).toEqual([
      ['Maya, Chen', 31, 91.5, 1, '2025-01-15', '00123'],
      ['Leo "The Boss" Kim', null, 78, 0, '2025-02-01', '00456'],
    ]);
  });

  it('handles BOM, CRLF, quoted newlines, and blank lines', () => {
    const input = '\uFEFFid,note\r\n1,"line one\r\nline two"\r\n\r\n2,"plain"\r\n';
    const { table } = parseCsv(input, { tableName: 'notes' });
    expect(table.columns.map((column) => column.name)).toEqual(['id', 'note']);
    expect(table.rows).toEqual([
      [1, 'line one\nline two'],
      [2, 'plain'],
    ]);
  });

  it('detects semicolons and parses TSV via file extension', () => {
    const semicolon = parseCsv('city;pop\nParis;2100000\nLyon;520000', { tableName: 'cities' });
    expect(semicolon.delimiter).toBe(';');
    expect(semicolon.table.columns.map((column) => column.type)).toEqual(['TEXT', 'INTEGER']);

    const tsv = parseCsvFile('id\tlabel\n1\talpha\n2\tbeta\n', 'Labels 2025.tsv');
    expect(tsv.delimiter).toBe('\t');
    expect(tsv.table.name).toBe('labels_2025');
    expect(tsv.table.rows).toEqual([
      [1, 'alpha'],
      [2, 'beta'],
    ]);
  });

  it('pads short rows and generates columns for extra fields', () => {
    const { table, warnings } = parseCsv('a,b\n1\n2,3,extra', { tableName: 'ragged' });
    expect(table.columns.map((column) => column.name)).toEqual(['a', 'b', 'column_3']);
    expect(table.rows).toEqual([
      [1, null, null],
      [2, 3, 'extra'],
    ]);
    expect(warnings.some((warning) => warning.includes('extra field'))).toBe(true);
    expect(warnings.some((warning) => warning.includes('short row'))).toBe(true);
  });

  it('deduplicates headers and names blank headers', () => {
    const { table } = parseCsv('id,Name,name,,id\n1,a,b,c,d', { tableName: 'dupes' });
    expect(table.columns.map((column) => column.name)).toEqual(['id', 'Name', 'name_2', 'column_4', 'id_2']);
  });

  it('supports header-only files and tolerates unclosed quotes', () => {
    const headerOnly = parseCsv('a,b\n', { tableName: 'empty_rows' });
    expect(headerOnly.table.rows).toEqual([]);
    expect(headerOnly.table.columns.every((column) => column.type === 'TEXT')).toBe(true);

    const unclosed = parseCsv('a,b\n1,"oops', { tableName: 'broken' });
    expect(unclosed.table.rows).toEqual([[1, 'oops']]);
    expect(unclosed.warnings.join(' ')).toContain('unclosed quote');
  });

  it('throws friendly errors for empty input', () => {
    expect(() => parseCsv('   \n ')).toThrow(DataParseError);
    expect(() => parseCsv('')).toThrow(/empty/i);
  });
});