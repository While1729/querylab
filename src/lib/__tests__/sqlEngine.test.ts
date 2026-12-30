import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DataParseError, QueryExecutionError } from '../errors';
import { parseCsv } from '../parseCsv';
import { SqlEngine } from '../sqlEngine';
import { createTestEngine } from '../../test/sqlTestHelper';

function captureError(action: () => unknown): QueryExecutionError {
  try {
    action();
  } catch (error) {
    expect(error).toBeInstanceOf(QueryExecutionError);
    return error as QueryExecutionError;
  }
  throw new Error('Expected the query to throw a QueryExecutionError');
}

describe('SqlEngine', () => {
  let engine: SqlEngine;

  beforeEach(async () => {
    engine = await createTestEngine();
  });

  afterEach(() => {
    engine.reset();
  });

  it('loads a parsed table, reports schema, and runs aggregate SQL', () => {
    const parsed = parseCsv('id,name,amount,active\n1,Ada,10.5,true\n2,Lin,,false\n3,Sam,7,true', {
      tableName: 'Orders.csv',
    }).table;

    const load = engine.loadTables([parsed]);
    expect(load.loaded).toEqual([{ name: 'orders', rowCount: 3, kind: 'table' }]);
    expect(load.replaced).toEqual([]);

    const schema = engine.getSchema();
    expect(schema.tables).toHaveLength(1);
    expect(schema.tables[0]).toMatchObject({ name: 'orders', kind: 'table', rowCount: 3 });
    expect(schema.tables[0].columns.map((column) => `${column.name}:${column.type}`)).toEqual([
      'id:INTEGER',
      'name:TEXT',
      'amount:REAL',
      'active:BOOLEAN',
    ]);

    const summary = engine.run('SELECT COUNT(*) AS n, ROUND(SUM(amount), 2) AS total FROM orders WHERE active = 1;');
    expect(summary.statementCount).toBe(1);
    expect(summary.totalRows).toBe(1);
    expect(summary.results[0].columns).toEqual(['n', 'total']);
    expect(summary.results[0].columnTypes).toEqual(['number', 'number']);
    expect(summary.results[0].rows).toEqual([[2, 17.5]]);
  });

  it('replaces existing objects with the same name when reloading', () => {
    const first = parseCsv('a\n1\n2', { tableName: 'things' }).table;
    const second = parseCsv('b\nx', { tableName: 'things' }).table;
    engine.loadTables([first]);
    const reload = engine.loadTables([second]);
    expect(reload.replaced).toEqual(['things']);
    expect(engine.getSchema().tables[0].columns.map((column) => column.name)).toEqual(['b']);
    expect(engine.run('SELECT COUNT(*) FROM things').results[0].rows[0][0]).toBe(1);
  });

  it('executes multiple statements sequentially and reports each result', () => {
    const summary = engine.run(
      "CREATE TABLE notes (id INTEGER, body TEXT);\nINSERT INTO notes VALUES (1, 'a'), (2, 'b');\nUPDATE notes SET body = 'c' WHERE id = 2;\nSELECT * FROM notes ORDER BY id;",
    );
    expect(summary.statementCount).toBe(4);
    expect(summary.results.map((result) => result.kind)).toEqual(['ok', 'ok', 'ok', 'rows']);
    expect(summary.results[0].message).toBe('Statement executed successfully.');
    expect(summary.results[1].affectedRows).toBe(2);
    expect(summary.results[2].affectedRows).toBe(1);
    expect(summary.results[3].rows).toEqual([
      [1, 'a'],
      [2, 'c'],
    ]);
    expect(summary.results[3].startLine).toBe(4);
    expect(summary.totalRows).toBe(2);
    expect(summary.elapsedMs).toBeGreaterThanOrEqual(0);
    expect(engine.getSchema().tables.map((table) => table.name)).toEqual(['notes']);
  });

  it('caps huge result sets at maxRows and marks them truncated', () => {
    engine.run('CREATE TABLE nums AS WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM c WHERE x < 10) SELECT x FROM c;');
    const capped = engine.run('SELECT x FROM nums ORDER BY x;', { maxRows: 3 });
    expect(capped.results[0].rowCount).toBe(3);
    expect(capped.results[0].rows).toEqual([[1], [2], [3]]);
    expect(capped.results[0].truncated).toBe(true);
    expect(capped.results[0].message).toContain('truncated');

    const exact = engine.run('SELECT x FROM nums ORDER BY x;', { maxRows: 10 });
    expect(exact.results[0].rowCount).toBe(10);
    expect(exact.results[0].truncated).toBe(false);
  });

  it('keeps empty row-returning results as rows with column metadata', () => {
    engine.run('CREATE TABLE empty_t (id INTEGER, label TEXT);');
    const summary = engine.run('SELECT id, label FROM empty_t WHERE id > 10;');
    expect(summary.results[0].kind).toBe('rows');
    expect(summary.results[0].columns).toEqual(['id', 'label']);
    expect(summary.results[0].columnTypes).toEqual(['null', 'null']);
    expect(summary.results[0].rows).toEqual([]);
    expect(summary.results[0].rowCount).toBe(0);
  });

  it('locates syntax errors and missing tables on the right line', () => {
    engine.run('CREATE TABLE users (id INTEGER, name TEXT);');
    const syntax = captureError(() => engine.run('SELECT id,\n       name\nFORM users;'));
    expect(syntax.line).toBe(3);
    expect(syntax.column).toBe(6);
    expect(syntax.statementIndex).toBe(0);
    expect(syntax.message).toContain('near "users"');

    const missing = captureError(() => engine.run('SELECT 1;\n\nSELECT *\nFROM ghosts;'));
    expect(missing.statementIndex).toBe(1);
    expect(missing.line).toBe(4);
    expect(missing.message).toContain('no such table: ghosts');
    expect(missing.rolledBack).toBe(false);
  });

  it('rolls back a failed multi-statement mutation batch atomically', () => {
    engine.loadTables([parseCsv('id,name\n1,Ada\n2,Lin', { tableName: 'people' }).table]);
    const error = captureError(() =>
      engine.run(
        "INSERT INTO people VALUES (3, 'Sam');\nUPDATE people SET name = 'Changed' WHERE id = 1;\nINSERT INTO missing_table VALUES (1);",
      ),
    );
    expect(error.statementIndex).toBe(2);
    expect(error.line).toBe(3);
    expect(error.rolledBack).toBe(true);

    const after = engine.run('SELECT id, name FROM people ORDER BY id;');
    expect(after.results[0].rows).toEqual([
      [1, 'Ada'],
      [2, 'Lin'],
    ]);
  });

  it('normalizes BLOBs and detects mixed/string/number column types', () => {
    const summary = engine.run(
      "SELECT X'DEADBEEF' AS blob_col, 'hello' AS text_col, 42 AS int_col, NULL AS null_col\nUNION ALL\nSELECT X'00', 'world', 7.5, NULL;",
    );
    const result = summary.results[0];
    expect(result.rows[0][0]).toBe('0xdeadbeef');
    expect(result.rows[1][0]).toBe('0x00');
    expect(result.columnTypes).toEqual(['string', 'string', 'number', 'null']);

    const mixed = engine.run("SELECT 1 AS value UNION ALL SELECT 'text';").results[0];
    expect(mixed.columnTypes).toEqual(['mixed']);
  });

  it('supports quoting identifiers with spaces and Unicode', () => {
    const parsed = parseCsv('城市,销售额\n南昌,120\n上海,340', { tableName: '城市 销售.csv' }).table;
    engine.loadTables([parsed]);
    const schema = engine.getSchema();
    expect(schema.tables[0].name).toBe('城市_销售');
    expect(schema.tables[0].columns.map((column) => column.name)).toEqual(['城市', '销售额']);
    const summary = engine.run('SELECT "城市", "销售额" FROM "城市_销售" ORDER BY "销售额" DESC;');
    expect(summary.results[0].rows).toEqual([
      ['上海', 340],
      ['南昌', 120],
    ]);
  });

  it('drops tables and views by name', () => {
    engine.run('CREATE TABLE t (a INTEGER); CREATE VIEW v AS SELECT a FROM t;');
    expect(engine.dropObject('missing')).toBe(false);
    expect(engine.dropObject('v')).toBe(true);
    expect(engine.getSchema().tables.map((table) => table.name)).toEqual(['t']);
    expect(engine.dropObject('t')).toBe(true);
    expect(engine.getSchema().tables).toEqual([]);
  });

  it('round-trips tables, rows, views, indexes, and triggers through SQLite import', () => {
    engine.run(
      `CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT, tag TEXT);
       CREATE INDEX idx_notes_tag ON notes(tag);
       CREATE VIEW tagged_notes AS SELECT id, body, tag FROM notes WHERE tag IS NOT NULL;
       CREATE TRIGGER notes_trim AFTER INSERT ON notes
       BEGIN
         UPDATE notes SET body = trim(body) WHERE id = NEW.id;
       END;
       INSERT INTO notes (body, tag) VALUES ('  hello  ', 'x'), ('world', NULL);`,
    );

    const bytes = engine.exportDatabase();
    engine.reset();
    const imported = engine.importSqlite(bytes, 'my-notes.sqlite');
    expect(imported.warnings).toEqual([]);
    expect(imported.loaded).toEqual([{ name: 'notes', rowCount: 2, kind: 'table' }]);
    expect(imported.replaced).toEqual([]);

    const schema = engine.getSchema();
    expect(schema.tables.map((table) => `${table.name}:${table.kind}:${table.rowCount}`)).toEqual([
      'notes:table:2',
      'tagged_notes:view:1',
    ]);

    const viewRows = engine.run('SELECT body FROM tagged_notes;').results[0].rows;
    expect(viewRows).toEqual([['hello']]);

    const insert = engine.run("INSERT INTO notes (body, tag) VALUES ('  fresh  ', 'y'); SELECT body FROM notes ORDER BY id DESC LIMIT 1;");
    expect(insert.results[0].affectedRows).toBe(1);
    expect(insert.results[1].rows).toEqual([['fresh']]);
  });

  it('rejects invalid SQLite files and empty SQL scripts', () => {
    expect(() => engine.importSqlite(new Uint8Array([1, 2, 3]), 'fake.db')).toThrow(DataParseError);
    expect(() => engine.importSqlite(new Uint8Array(0), 'empty.db')).toThrow(/empty/i);

    const empty = captureError(() => engine.run('  -- nothing here\n'));
    expect(empty.line).toBe(1);
    expect(empty.message).toContain('Nothing to run');
  });

  it('raises parse errors without leaving partial state when loading empty tables fails', () => {
    expect(() => engine.loadTables([{ name: 'broken', columns: [], rows: [] }])).toThrow(DataParseError);
    expect(engine.getSchema().tables).toEqual([]);
  });
});