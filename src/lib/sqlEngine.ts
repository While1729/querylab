import { DataParseError, QueryExecutionError } from './errors';
import { locateSqlErrorLine } from './sqlError';
import { firstKeyword, isDmlStatement, isMutatingSql, splitSqlStatements } from './sqlSplit';
import type { SqlStatement } from './sqlSplit';
import { normalizeDeclaredType, quoteIdent } from './sqlUtils';
import type {
  ColumnInfo,
  LoadedTableSummary,
  ParsedTable,
  QueryResultSet,
  QueryRunSummary,
  ResultColumnType,
  SchemaSnapshot,
  SqlCell,
  TableInfo,
} from './types';

export const DEFAULT_MAX_ROWS = 50_000;

export interface EngineRunOptions {
  maxRows?: number;
}

export interface EngineLoadResult {
  loaded: LoadedTableSummary[];
  replaced: string[];
}

export interface EngineImportResult {
  loaded: LoadedTableSummary[];
  replaced: string[];
  warnings: string[];
}

interface SqliteObjectRow {
  name: string;
  type: string;
  sql: string | null;
}

type SqlJsFactory = typeof import('sql.js');
type SqlJsModule = Awaited<ReturnType<SqlJsFactory>>;
type SqlDatabase = InstanceType<SqlJsModule['Database']>;
type SqlStatementHandle = ReturnType<SqlDatabase['prepare']>;

function now(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

function cleanSqliteError(error: unknown): string {
  const raw = errorMessage(error).trim();
  return raw.replace(/^in (?:prepare|step|exec),?\s*/i, '') || 'Unknown SQL error';
}

function normalizeSqlCell(value: unknown): SqlCell {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return value;
  if (typeof value === 'string') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value instanceof Uint8Array) {
    const preview = Array.from(value.slice(0, 16))
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
    return value.length > 16 ? `0x${preview}... (${value.length} bytes)` : `0x${preview}`;
  }
  return String(value);
}

function inferResultColumnTypes(rows: SqlCell[][], columnCount: number): ResultColumnType[] {
  const types: Array<ResultColumnType | undefined> = new Array(columnCount).fill(undefined);
  for (const row of rows) {
    for (let column = 0; column < columnCount; column += 1) {
      const value = row[column];
      if (value === null || value === undefined) continue;
      const current: ResultColumnType = typeof value === 'number' ? 'number' : 'string';
      const existing = types[column];
      if (existing === undefined) types[column] = current;
      else if (existing !== current) types[column] = 'mixed';
    }
  }
  return Array.from({ length: columnCount }, (_, index) => types[index] ?? 'null');
}

/**
 * Local SQL engine: a thin, testable layer around a sql.js (SQLite WASM)
 * database. It knows nothing about the DOM or the worker, so the exact same
 * class powers the browser worker and the Node test-suite.
 */
export class SqlEngine {
  private db: SqlDatabase;

  constructor(private readonly SQL: SqlJsModule) {
    this.db = new SQL.Database();
  }

  /** Discards all tables and starts with a clean in-memory database. */
  reset(): void {
    this.db.close();
    this.db = new this.SQL.Database();
  }

  /** Raw SQLite export, handy for tests and round-trip imports. */
  exportDatabase(): Uint8Array {
    return this.db.export();
  }

  private getObjectType(name: string): string | null {
    const stmt = this.db.prepare(
      'SELECT type FROM sqlite_master WHERE name = ? COLLATE NOCASE AND type IN (\'table\', \'view\', \'index\', \'trigger\') LIMIT 1',
    );
    try {
      stmt.bind([name]);
      if (!stmt.step()) return null;
      const row = stmt.get();
      return row[0] === null ? null : String(row[0]);
    } finally {
      stmt.free();
    }
  }

  private dropByType(name: string, type: string): void {
    const keyword =
      type === 'view' ? 'VIEW' : type === 'index' ? 'INDEX' : type === 'trigger' ? 'TRIGGER' : 'TABLE';
    this.db.run(`DROP ${keyword} IF EXISTS ${quoteIdent(name)}`);
  }

  /** Drops a user table or view by name. Returns true when something was dropped. */
  dropObject(name: string): boolean {
    const type = this.getObjectType(name);
    if (type !== 'table' && type !== 'view') return false;
    this.dropByType(name, type);
    return true;
  }

  /**
   * Materialises parsed tables into the local database inside a transaction.
   * Existing tables/views with the same name are replaced.
   */
  loadTables(tables: ParsedTable[]): EngineLoadResult {
    const loaded: LoadedTableSummary[] = [];
    const replaced = new Set<string>();
    if (tables.length === 0) return { loaded, replaced: [] };

    this.db.run('BEGIN');
    try {
      for (const table of tables) {
        if (!table.columns.length) {
          throw new DataParseError(`Table "${table.name}" has no columns to load.`);
        }

        const existingType = this.getObjectType(table.name);
        if (existingType === 'table' || existingType === 'view') {
          this.dropByType(table.name, existingType);
          replaced.add(table.name);
        }

        const columnSql = table.columns
          .map((column) => `${quoteIdent(column.name)} ${column.type}`)
          .join(', ');
        this.db.run(`CREATE TABLE ${quoteIdent(table.name)} (${columnSql})`);

        if (table.rows.length > 0) {
          const placeholders = table.columns.map(() => '?').join(', ');
          const insert = this.db.prepare(
            `INSERT INTO ${quoteIdent(table.name)} VALUES (${placeholders})`,
          );
          try {
            for (const row of table.rows) {
              insert.run(row as Array<string | number | null>);
            }
          } finally {
            insert.free();
          }
        }

        loaded.push({ name: table.name, rowCount: table.rows.length, kind: 'table' });
      }
      this.db.run('COMMIT');
    } catch (error) {
      try {
        this.db.run('ROLLBACK');
      } catch {
        // Ignore rollback failures and surface the original error.
      }
      if (error instanceof DataParseError) throw error;
      throw new DataParseError(`Couldn't load table data: ${cleanSqliteError(error)}`);
    }

    return { loaded, replaced: Array.from(replaced) };
  }

  /**
   * Imports all user tables, views, indexes, and triggers from a SQLite file
   * into the current in-memory database.
   */
  importSqlite(bytes: Uint8Array, fileName = 'database.sqlite'): EngineImportResult {
    if (bytes.length === 0) {
      throw new DataParseError('The SQLite file is empty.');
    }
    const header = new TextDecoder('ascii').decode(bytes.slice(0, 16));
    if (!header.startsWith('SQLite format 3')) {
      throw new DataParseError(`"${fileName}" is not a valid SQLite database file.`);
    }

    let temp: SqlDatabase;
    try {
      temp = new this.SQL.Database(bytes);
    } catch (error) {
      throw new DataParseError(`Couldn't open "${fileName}" as a SQLite database: ${cleanSqliteError(error)}`);
    }

    const loaded: LoadedTableSummary[] = [];
    const replaced = new Set<string>();
    const warnings: string[] = [];

    try {
      let objects: SqliteObjectRow[];
      try {
        const result = temp.exec(
          "SELECT name, type, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND sql IS NOT NULL AND type IN ('table', 'view', 'index', 'trigger') ORDER BY rowid",
        );
        objects = (result[0]?.values ?? []).map((row) => ({
          name: String(row[0]),
          type: String(row[1]),
          sql: row[2] === null ? null : String(row[2]),
        }));
      } catch (error) {
        throw new DataParseError(`"${fileName}" is not a readable SQLite database: ${cleanSqliteError(error)}`);
      }

      const tables = objects.filter((object) => object.type === 'table');
      const views = objects.filter((object) => object.type === 'view');
      const indexes = objects.filter((object) => object.type === 'index');
      const triggers = objects.filter((object) => object.type === 'trigger');

      this.db.run('BEGIN');
      try {
        for (const table of tables) {
          if (!table.sql) continue;
          const xinfo = temp.exec(`PRAGMA table_xinfo(${quoteIdent(table.name)})`);
          const writableColumns = (xinfo[0]?.values ?? [])
            .filter((row) => Number(row[6] ?? 0) === 0)
            .map((row) => String(row[1]));

          const existingType = this.getObjectType(table.name);
          if (existingType === 'table' || existingType === 'view') {
            this.dropByType(table.name, existingType);
            replaced.add(table.name);
          }

          this.db.run(table.sql);

          let rowCount = 0;
          if (writableColumns.length > 0) {
            const columnList = writableColumns.map((column) => quoteIdent(column)).join(', ');
            const select = temp.prepare(`SELECT ${columnList} FROM ${quoteIdent(table.name)}`);
            const insert = this.db.prepare(
              `INSERT INTO ${quoteIdent(table.name)} (${columnList}) VALUES (${writableColumns
                .map(() => '?')
                .join(', ')})`,
            );
            try {
              while (select.step()) {
                insert.run(select.get());
                rowCount += 1;
              }
            } finally {
              select.free();
              insert.free();
            }
          }
          loaded.push({ name: table.name, rowCount, kind: 'table' });
        }

        for (const view of views) {
          if (!view.sql) continue;
          const existingType = this.getObjectType(view.name);
          if (existingType === 'table' || existingType === 'view') {
            this.dropByType(view.name, existingType);
            replaced.add(view.name);
          }
          this.db.run(view.sql);
        }

        for (const secondary of [...indexes, ...triggers]) {
          if (!secondary.sql) continue;
          const existingType = this.getObjectType(secondary.name);
          if (existingType) this.dropByType(secondary.name, existingType);
          try {
            this.db.run(secondary.sql);
          } catch (error) {
            warnings.push(`Skipped ${secondary.type} "${secondary.name}": ${cleanSqliteError(error)}`);
          }
        }

        this.db.run('COMMIT');
      } catch (error) {
        try {
          this.db.run('ROLLBACK');
        } catch {
          // Ignore rollback failures.
        }
        throw new DataParseError(`Couldn't import "${fileName}": ${cleanSqliteError(error)}`);
      }

      if (tables.length === 0 && views.length === 0) {
        warnings.push('The SQLite file contains no user tables or views.');
      } else if (tables.length === 0) {
        for (const view of views) {
          loaded.push({ name: view.name, rowCount: 0, kind: 'view' });
        }
      }
    } finally {
      temp.close();
    }

    return { loaded, replaced: Array.from(replaced), warnings };
  }

  private executeStatement(statement: SqlStatement, statementIndex: number, maxRows: number): QueryResultSet {
    const startedAt = now();
    const stmt = this.db.prepare(statement.sql);
    try {
      const columns = stmt.getColumnNames();
      const rows: SqlCell[][] = [];
      let truncated = false;

      if (columns.length > 0) {
        while (rows.length < maxRows && stmt.step()) {
          rows.push(stmt.get().map(normalizeSqlCell));
        }
        if (rows.length >= maxRows && stmt.step()) {
          truncated = true;
        }
      } else {
        // DDL / DML statements without a result set execute on the first step.
        stmt.step();
      }

      const durationMs = now() - startedAt;
      const dml = isDmlStatement(statement.sql);

      if (columns.length > 0) {
        const columnTypes = inferResultColumnTypes(rows, columns.length);
        return {
          statementIndex,
          statement: statement.sql,
          startLine: statement.startLine,
          endLine: statement.endLine,
          kind: 'rows',
          columns,
          columnTypes,
          rows,
          rowCount: rows.length,
          truncated,
          durationMs,
          affectedRows: 0,
          message: truncated
            ? `Returned the first ${maxRows.toLocaleString('en-US')} rows (result truncated).`
            : `${rows.length.toLocaleString('en-US')} row(s) returned.`,
        };
      }

      const affectedRows = dml ? this.db.getRowsModified() : 0;
      return {
        statementIndex,
        statement: statement.sql,
        startLine: statement.startLine,
        endLine: statement.endLine,
        kind: 'ok',
        columns: [],
        columnTypes: [],
        rows: [],
        rowCount: 0,
        truncated: false,
        durationMs,
        affectedRows,
        message: dml ? `${affectedRows.toLocaleString('en-US')} row(s) affected.` : 'Statement executed successfully.',
      };
    } finally {
      stmt.free();
    }
  }

  /**
   * Executes one or more SQL statements in order.
   * - Stops at the first failing statement and throws QueryExecutionError with
   *   the editor line of the failure.
   * - Multi-statement batches that mutate data are rolled back atomically on
   *   failure, so a typo never leaves a half-loaded table behind.
   * - Row-returning statements are capped at `maxRows` (default 50,000).
   */
  run(sql: string, options: EngineRunOptions = {}): QueryRunSummary {
    const maxRows = Math.max(0, options.maxRows ?? DEFAULT_MAX_ROWS);
    const statements = splitSqlStatements(sql);
    if (statements.length === 0) {
      throw new QueryExecutionError('Nothing to run — write a SQL statement first.', {
        line: 1,
        statementIndex: 0,
      });
    }

    const shouldBackup = statements.length > 1 && statements.some((statement) => isMutatingSql(statement.sql));
    let backup: Uint8Array | null = null;
    if (shouldBackup) {
      try {
        backup = this.db.export();
      } catch {
        backup = null;
      }
    }

    const startedAt = now();
    const results: QueryResultSet[] = [];

    for (let index = 0; index < statements.length; index += 1) {
      const statement = statements[index];
      try {
        results.push(this.executeStatement(statement, index, maxRows));
      } catch (error) {
        let rolledBack = false;
        if (backup) {
          try {
            this.db.close();
            this.db = new this.SQL.Database(backup);
            rolledBack = true;
          } catch {
            rolledBack = false;
          }
        }
        const message = cleanSqliteError(error);
        const location = locateSqlErrorLine(message, statement.sql, statement.startLine);
        throw new QueryExecutionError(message, {
          line: location.line,
          column: location.column,
          statementIndex: index,
          statement: statement.sql,
          rolledBack,
        });
      }
    }

    const elapsedMs = now() - startedAt;
    const totalRows = results.reduce((sum, result) => sum + result.rowCount, 0);
    return {
      results,
      elapsedMs,
      statementCount: statements.length,
      totalRows,
    };
  }

  /** Reads the current schema, column types, and row counts from SQLite. */
  getSchema(): SchemaSnapshot {
    const objectsResult = this.db.exec(
      "SELECT name, type FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' AND type IN ('table', 'view') ORDER BY CASE type WHEN 'table' THEN 0 ELSE 1 END, rowid",
    );
    const objects = (objectsResult[0]?.values ?? []).map((row) => ({
      name: String(row[0]),
      type: String(row[1]),
    }));

    const tables: TableInfo[] = [];
    for (const object of objects) {
      const columns: ColumnInfo[] = [];
      try {
        const info = this.db.exec(`PRAGMA table_info(${quoteIdent(object.name)})`);
        for (const row of info[0]?.values ?? []) {
          columns.push({
            name: String(row[1]),
            type: normalizeDeclaredType(row[2] === null ? '' : String(row[2])),
            nullable: Number(row[3] ?? 0) === 0,
          });
        }
      } catch {
        // Keep whatever columns were readable.
      }

      let rowCount = 0;
      try {
        const countResult = this.db.exec(`SELECT COUNT(*) FROM ${quoteIdent(object.name)}`);
        rowCount = Number(countResult[0]?.values?.[0]?.[0] ?? 0);
      } catch {
        rowCount = 0;
      }

      tables.push({
        name: object.name,
        kind: object.type === 'view' ? 'view' : 'table',
        rowCount,
        columns,
      });
    }

    return { tables };
  }

  /**
   * Helper for tests/tools: returns the leading keyword of a statement.
   * Re-exported here so callers do not need to depend on sqlSplit directly.
   */
  static firstKeyword = firstKeyword;
}

/** Convenience type guard used by the worker when describing errors. */
export function isQueryExecutionError(error: unknown): error is QueryExecutionError {
  return error instanceof QueryExecutionError;
}

export type { SqlStatementHandle };