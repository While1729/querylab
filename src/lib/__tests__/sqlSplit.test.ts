import { describe, expect, it } from 'vitest';
import { locateSqlErrorLine } from '../sqlError';
import { firstKeyword, hasSqlContent, isDmlStatement, isMutatingSql, splitSqlStatements } from '../sqlSplit';

describe('splitSqlStatements', () => {
  it('splits multiple statements and reports 1-based lines', () => {
    const statements = splitSqlStatements('SELECT 1;\n\nSELECT 2;\nSELECT 3');
    expect(statements).toHaveLength(3);
    expect(statements.map((statement) => statement.sql)).toEqual(['SELECT 1', 'SELECT 2', 'SELECT 3']);
    expect(statements.map((statement) => statement.startLine)).toEqual([1, 3, 4]);
    expect(statements[0].endLine).toBe(1);
  });

  it('ignores semicolons inside strings, quoted identifiers, and comments', () => {
    const sql = `SELECT ';' AS a, "x;y" AS b; -- comment with ;
/* block ; */
SELECT 2 AS "still;one";`;
    const statements = splitSqlStatements(sql);
    expect(statements).toHaveLength(2);
    expect(statements[0].sql).toContain("SELECT ';'");
    expect(statements[1].startLine).toBe(3);
    expect(statements[1].sql).toContain('/* block ; */');
  });

  it('keeps CREATE TRIGGER bodies together, including CASE ... END', () => {
    const sql = [
      'CREATE TABLE t(a);',
      'CREATE TRIGGER tr AFTER INSERT ON t',
      'BEGIN',
      '  UPDATE t SET a = CASE WHEN a > 1 THEN 2 ELSE a END;',
      '  INSERT INTO log VALUES (NEW.a);',
      'END;',
      'SELECT * FROM t;',
    ].join('\n');
    const statements = splitSqlStatements(sql);
    expect(statements).toHaveLength(3);
    expect(statements[1].sql).toContain('CREATE TRIGGER');
    expect(statements[1].sql).toContain('INSERT INTO log');
    expect(statements[1].startLine).toBe(2);
    expect(statements[1].endLine).toBe(6);
    expect(statements[2].startLine).toBe(7);
    expect(statements[2].sql).toBe('SELECT * FROM t');
  });

  it('drops comment-only fragments and handles CRLF', () => {
    expect(splitSqlStatements('   -- just a comment\n/* nothing */ ; ; ')).toEqual([]);
    expect(hasSqlContent('-- x')).toBe(false);
    expect(hasSqlContent("SELECT '-- not a comment'")).toBe(true);

    const statements = splitSqlStatements('-- lead\r\nSELECT 1;\r\n\r\nSELECT 2;');
    expect(statements).toHaveLength(2);
    expect(statements[0].startLine).toBe(2);
    expect(statements[1].startLine).toBe(4);
  });

  it('handles escaped quotes and brackets', () => {
    const statements = splitSqlStatements("SELECT 'it''s; fine'; SELECT [odd;name] FROM t; SELECT `a;b`;");
    expect(statements).toHaveLength(3);
    expect(statements.map((statement) => statement.sql)).toEqual([
      "SELECT 'it''s; fine'",
      'SELECT [odd;name] FROM t',
      'SELECT `a;b`',
    ]);
  });
});

describe('keyword helpers', () => {
  it('detects mutating statements', () => {
    expect(isMutatingSql('SELECT 1')).toBe(false);
    expect(isMutatingSql('INSERT INTO t VALUES (1)')).toBe(true);
    expect(isMutatingSql('/* c */ CREATE TABLE x(a)')).toBe(true);
    expect(isMutatingSql('WITH x AS (SELECT 1) INSERT INTO t SELECT * FROM x')).toBe(true);
    expect(isMutatingSql('-- INSERT\nSELECT 1')).toBe(false);
    expect(isDmlStatement('UPDATE t SET a = 1')).toBe(true);
    expect(isDmlStatement('WITH x AS (SELECT 1) DELETE FROM t')).toBe(true);
    expect(isDmlStatement('SELECT 1')).toBe(false);
    expect(firstKeyword('-- note\n  select 1')).toBe('SELECT');
  });
});

describe('locateSqlErrorLine', () => {
  it('finds syntax-error tokens on the right line', () => {
    const statement = 'SELECT id,\n       name\nFORM users';
    expect(locateSqlErrorLine('near "FORM": syntax error', statement, 3)).toEqual({ line: 5, column: 1 });
  });

  it('finds missing table/column references', () => {
    const statement = 'SELECT *\nFROM orders\nWHERE missing_col > 1';
    expect(locateSqlErrorLine('no such column: missing_col', statement, 10).line).toBe(12);
    const tableStatement = 'SELECT *\nFROM nope';
    expect(locateSqlErrorLine('no such table: nope', tableStatement, 1).line).toBe(2);
  });

  it('falls back to the statement start line', () => {
    expect(locateSqlErrorLine('UNIQUE constraint failed: users.id', 'INSERT INTO users VALUES (1)', 4)).toEqual({
      line: 4,
      column: 1,
    });
  });
});