import { describe, expect, it } from 'vitest';
import { DataParseError } from '../errors';
import { parseJson, tableFromRecords } from '../parseJson';

describe('parseJson', () => {
  it('parses an array of objects, unions keys, and infers types', () => {
    const json = JSON.stringify([
      { id: 1, name: 'Ada', active: true, joined: '2025-01-02', meta: { plan: 'pro' }, tags: ['math', 'code'] },
      { id: 2, name: 'Grace', active: false, joined: '2025-03-04', extra: 9.5 },
    ]);
    const result = parseJson(json, 'Team Members.json');
    expect(result.format).toBe('array');
    expect(result.tables).toHaveLength(1);
    const table = result.tables[0];
    expect(table.name).toBe('team_members');
    expect(table.columns.map((column) => `${column.name}:${column.type}`)).toEqual([
      'id:INTEGER',
      'name:TEXT',
      'active:BOOLEAN',
      'joined:DATE',
      'meta:TEXT',
      'tags:TEXT',
      'extra:REAL',
    ]);
    expect(table.rows).toEqual([
      [1, 'Ada', 1, '2025-01-02', '{"plan":"pro"}', '["math","code"]', null],
      [2, 'Grace', 0, '2025-03-04', null, null, 9.5],
    ]);
  });

  it('handles arrays of primitives and mixed arrays', () => {
    const primitives = parseJson('[10, 20, 30]', 'numbers.json');
    expect(primitives.tables[0].columns).toEqual([{ name: 'value', type: 'INTEGER', nullable: false }]);
    expect(primitives.tables[0].rows).toEqual([[10], [20], [30]]);

    const mixed = parseJson('[{"id": 1}, "loose", {"id": 2}]', 'mixed.json');
    expect(mixed.tables[0].columns.map((column) => column.name)).toEqual(['id', 'value']);
    expect(mixed.tables[0].rows).toEqual([
      [1, null],
      [null, 'loose'],
      [2, null],
    ]);
  });

  it('splits an object of arrays into multiple tables with unique names', () => {
    const json = JSON.stringify({
      Orders: [{ id: 1, total: 19.5 }],
      Products: [{ sku: 'A', price: 4 }],
      Empty: [],
    });
    const result = parseJson(json, 'store.json');
    expect(result.format).toBe('object-of-arrays');
    expect(result.tables.map((table) => table.name)).toEqual(['orders', 'products']);
    expect(result.warnings.join(' ')).toContain('Empty');
  });

  it('loads a single object as a one-row table and names duplicates safely', () => {
    const result = parseJson('{"full name":"Lin","score":98,"passed":true}', 'result-01.json');
    expect(result.format).toBe('single-object');
    expect(result.tables[0].name).toBe('result_01');
    expect(result.tables[0].rows).toEqual([['Lin', 98, 1]]);
    expect(result.tables[0].columns.map((column) => column.type)).toEqual(['TEXT', 'INTEGER', 'BOOLEAN']);

    const duplicates = parseJson('[{"a":1,"A":2}]', 'dupes.json');
    expect(duplicates.tables[0].columns.map((column) => column.name)).toEqual(['a', 'A_2']);
  });

  it('falls back to newline-delimited JSON', () => {
    const ndjson = '{"id":1,"team":"red"}\n{"id":2,"team":"blue"}\n';
    const result = parseJson(ndjson, 'events.ndjson');
    expect(result.format).toBe('ndjson');
    expect(result.tables[0].rows).toEqual([
      [1, 'red'],
      [2, 'blue'],
    ]);
    expect(result.warnings.join(' ')).toContain('newline-delimited');
  });

  it('throws helpful errors for empty or invalid payloads', () => {
    expect(() => parseJson('', 'x.json')).toThrow(DataParseError);
    expect(() => parseJson('[]', 'x.json')).toThrow(/array is empty/i);
    expect(() => parseJson('{}', 'x.json')).toThrow(/object is empty/i);
    expect(() => parseJson('{ "a": 1,', 'x.json')).toThrow(/Invalid JSON/i);
    expect(() => parseJson('[1, 2] trailing', 'x.json')).toThrow(/Invalid JSON/i);
    expect(() => parseJson('"just a string"', 'x.json')).toThrow(/Unsupported JSON structure/i);
    expect(() => parseJson('{"a": [], "b": []}', 'x.json')).toThrow(/only empty arrays/i);
  });

  it('keeps empty strings for text and maps empty values to NULL in typed columns', () => {
    const table = tableFromRecords('t', [
      { label: 'ok', amount: 10.5 },
      { label: '', amount: '  ' },
    ]);
    expect(table.columns).toEqual([
      { name: 'label', type: 'TEXT', nullable: true },
      { name: 'amount', type: 'REAL', nullable: true },
    ]);
    expect(table.rows).toEqual([
      ['ok', 10.5],
      ['', null],
    ]);
  });
});