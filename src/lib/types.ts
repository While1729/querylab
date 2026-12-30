/** Shared domain types for QueryLab. */

export type ColumnType = 'INTEGER' | 'REAL' | 'BOOLEAN' | 'DATE' | 'DATETIME' | 'TEXT';

export interface ColumnInfo {
  name: string;
  type: ColumnType;
  nullable: boolean;
}

/** A table ready to be materialised into the local SQLite database. */
export interface ParsedTable {
  name: string;
  columns: ColumnInfo[];
  /** Rows are already coerced to SQLite-friendly primitives. */
  rows: Array<Array<string | number | null>>;
}

export interface TableInfo {
  name: string;
  kind: 'table' | 'view';
  rowCount: number;
  columns: ColumnInfo[];
}

export interface SchemaSnapshot {
  tables: TableInfo[];
}

export type SqlCell = string | number | null;

export type ResultColumnType = 'number' | 'string' | 'boolean' | 'blob' | 'null' | 'mixed';

export interface QueryResultSet {
  /** Zero-based index of the statement inside the executed batch. */
  statementIndex: number;
  statement: string;
  startLine: number;
  endLine: number;
  kind: 'rows' | 'ok';
  columns: string[];
  columnTypes: ResultColumnType[];
  rows: SqlCell[][];
  rowCount: number;
  truncated: boolean;
  durationMs: number;
  affectedRows: number;
  message: string;
}

export interface QueryRunSummary {
  results: QueryResultSet[];
  elapsedMs: number;
  statementCount: number;
  totalRows: number;
}

/** Latest successful execution, kept in the UI even while a newer run fails. */
export interface LastRun {
  summary: QueryRunSummary;
  sql: string;
  executedAt: number;
}

export type ResultView = 'table' | 'chart';

export type ChartType = 'bar' | 'line' | 'scatter' | 'pie';

export interface ChartConfig {
  type: ChartType;
  x: string;
  y: string;
}

export interface QueryHistoryEntry {
  id: string;
  sql: string;
  executedAt: number;
  elapsedMs: number;
  rowCount: number;
  status: 'success' | 'error';
  errorMessage?: string;
}

export interface FavoriteQuery {
  id: string;
  sql: string;
  savedAt: number;
}

export interface LoadedTableSummary {
  name: string;
  rowCount: number;
  kind: 'table' | 'view';
}

export interface LoadResult {
  loaded: LoadedTableSummary[];
  replaced: string[];
  schema: SchemaSnapshot;
  warnings: string[];
  defaultQuery: string;
  sourceLabel: string;
}