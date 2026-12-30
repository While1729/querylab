/** Error types shared across parsers, the SQL engine, and worker RPC. */

export class DataParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DataParseError';
  }
}

export interface QueryErrorDetails {
  code: 'QUERY_ERROR';
  message: string;
  line: number;
  column?: number;
  statementIndex: number;
  statement?: string;
  rolledBack?: boolean;
}

export class QueryExecutionError extends Error {
  readonly line: number;
  readonly column?: number;
  readonly statementIndex: number;
  readonly statement?: string;
  readonly rolledBack: boolean;

  constructor(
    message: string,
    options: {
      line: number;
      column?: number;
      statementIndex: number;
      statement?: string;
      rolledBack?: boolean;
    },
  ) {
    super(message);
    this.name = 'QueryExecutionError';
    this.line = options.line;
    this.column = options.column;
    this.statementIndex = options.statementIndex;
    this.statement = options.statement;
    this.rolledBack = options.rolledBack ?? false;
  }

  toDetails(): QueryErrorDetails {
    return {
      code: 'QUERY_ERROR',
      message: this.message,
      line: this.line,
      column: this.column,
      statementIndex: this.statementIndex,
      statement: this.statement,
      rolledBack: this.rolledBack,
    };
  }
}