/** SQL text utilities: multi-statement splitting and light keyword inspection. */

export interface SqlStatement {
  sql: string;
  /** 1-based line number where the statement starts. */
  startLine: number;
  /** 1-based line number where the statement ends. */
  endLine: number;
}

function countNewlines(text: string): number {
  let count = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '\n') count += 1;
  }
  return count;
}

function skipQuoted(source: string, start: number, quote: string, closeQuote: string): { next: number; newlines: number } {
  let i = start + 1;
  let newlines = 0;
  while (i < source.length) {
    const ch = source[i];
    if (ch === '\n') newlines += 1;
    if (ch === closeQuote) {
      if (quote !== '[' && source[i + 1] === closeQuote) {
        i += 2;
        continue;
      }
      return { next: i + 1, newlines };
    }
    i += 1;
  }
  return { next: i, newlines };
}

/** True when a fragment contains more than whitespace and SQL comments. */
export function hasSqlContent(sql: string): boolean {
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i];
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f') {
      i += 1;
      continue;
    }
    if (ch === '-' && sql[i + 1] === '-') {
      i += 2;
      while (i < sql.length && sql[i] !== '\n') i += 1;
      continue;
    }
    if (ch === '/' && sql[i + 1] === '*') {
      i += 2;
      while (i < sql.length && !(sql[i] === '*' && sql[i + 1] === '/')) i += 1;
      i += 2;
      continue;
    }
    return true;
  }
  return false;
}

/**
 * Splits a SQL script into individual statements on top-level semicolons.
 * Semicolons inside strings, quoted identifiers, comments, and CREATE TRIGGER
 * bodies (BEGIN ... END) do not terminate a statement.
 */
export function splitSqlStatements(input: string): SqlStatement[] {
  const statements: SqlStatement[] = [];
  const length = input.length;
  let i = 0;
  let line = 1;
  let segmentStart = 0;
  let segmentStartLine = 1;

  let triggerState: 'unknown' | 'no' | 'yes' = 'unknown';
  let prefixWords: string[] = [];
  let triggerDepth = 0;
  let caseDepth = 0;

  const resetStatementState = () => {
    triggerState = 'unknown';
    prefixWords = [];
    triggerDepth = 0;
    caseDepth = 0;
  };

  const finishSegment = (endExclusive: number) => {
    const raw = input.slice(segmentStart, endExclusive);
    // Skip leading whitespace and comments so startLine points at real SQL.
    let triviaEnd = 0;
    while (triviaEnd < raw.length) {
      const ch = raw[triviaEnd];
      if (/\s/.test(ch)) {
        triviaEnd += 1;
        continue;
      }
      if (ch === '-' && raw[triviaEnd + 1] === '-') {
        triviaEnd += 2;
        while (triviaEnd < raw.length && raw[triviaEnd] !== '\n') triviaEnd += 1;
        if (triviaEnd < raw.length) triviaEnd += 1;
        continue;
      }
      if (ch === '/' && raw[triviaEnd + 1] === '*') {
        triviaEnd += 2;
        while (triviaEnd < raw.length && !(raw[triviaEnd] === '*' && raw[triviaEnd + 1] === '/')) triviaEnd += 1;
        triviaEnd = Math.min(raw.length, triviaEnd + 2);
        continue;
      }
      break;
    }
    const body = raw.slice(triviaEnd);
    if (!hasSqlContent(body)) return;
    const trimmed = raw.trim();
    if (!trimmed) return;
    const startLine = segmentStartLine + countNewlines(raw.slice(0, triviaEnd));
    const endLine = startLine + countNewlines(body.trimEnd());
    statements.push({ sql: trimmed, startLine, endLine });
  };

  while (i < length) {
    const ch = input[i];

    if (ch === '-' && input[i + 1] === '-') {
      i += 2;
      while (i < length && input[i] !== '\n') i += 1;
      continue;
    }

    if (ch === '/' && input[i + 1] === '*') {
      i += 2;
      while (i < length && !(input[i] === '*' && input[i + 1] === '/')) {
        if (input[i] === '\n') line += 1;
        i += 1;
      }
      i = Math.min(length, i + 2);
      continue;
    }

    if (ch === "'" || ch === '"' || ch === '`' || ch === '[') {
      const closeQuote = ch === '[' ? ']' : ch;
      const skipped = skipQuoted(input, i, ch, closeQuote);
      line += skipped.newlines;
      i = skipped.next;
      continue;
    }

    if (ch === '\n') {
      line += 1;
      i += 1;
      continue;
    }

    if (/[A-Za-z_]/.test(ch)) {
      let end = i + 1;
      while (end < length && /[A-Za-z0-9_$]/.test(input[end])) end += 1;
      const word = input.slice(i, end).toUpperCase();

      if (triggerState === 'unknown') {
        prefixWords.push(word);
        const words = prefixWords;
        if (words[0] !== 'CREATE') {
          triggerState = 'no';
        } else if (words.length === 2) {
          if (words[1] === 'TRIGGER') triggerState = 'yes';
          else if (words[1] !== 'TEMP' && words[1] !== 'TEMPORARY') triggerState = 'no';
        } else if (words.length === 3) {
          const isTemporary = words[1] === 'TEMP' || words[1] === 'TEMPORARY';
          triggerState = isTemporary && words[2] === 'TRIGGER' ? 'yes' : 'no';
        }
      } else if (triggerState === 'yes') {
        if (word === 'BEGIN') {
          if (triggerDepth === 0) triggerDepth = 1;
        } else if (word === 'CASE') {
          caseDepth += 1;
        } else if (word === 'END') {
          if (caseDepth > 0) caseDepth -= 1;
          else if (triggerDepth > 0) triggerDepth -= 1;
        }
      }

      i = end;
      continue;
    }

    if (ch === ';') {
      const endsStatement = triggerState !== 'yes' || triggerDepth === 0;
      if (endsStatement) {
        finishSegment(i);
        i += 1;
        segmentStart = i;
        segmentStartLine = line;
        resetStatementState();
        continue;
      }
    }

    i += 1;
  }

  finishSegment(length);
  return statements;
}

/** Yields uppercase keywords outside comments, strings, and quoted identifiers. */
function collectKeywords(sql: string, limit = 24): string[] {
  const keywords: string[] = [];
  let i = 0;
  while (i < sql.length && keywords.length < limit) {
    const ch = sql[i];
    if (ch === '-' && sql[i + 1] === '-') {
      i += 2;
      while (i < sql.length && sql[i] !== '\n') i += 1;
      continue;
    }
    if (ch === '/' && sql[i + 1] === '*') {
      i += 2;
      while (i < sql.length && !(sql[i] === '*' && sql[i + 1] === '/')) i += 1;
      i += 2;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`' || ch === '[') {
      const closeQuote = ch === '[' ? ']' : ch;
      i = skipQuoted(sql, i, ch, closeQuote).next;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let end = i + 1;
      while (end < sql.length && /[A-Za-z0-9_$]/.test(sql[end])) end += 1;
      keywords.push(sql.slice(i, end).toUpperCase());
      i = end;
      continue;
    }
    i += 1;
  }
  return keywords;
}

export function firstKeyword(sql: string): string {
  return collectKeywords(sql, 1)[0] ?? '';
}

const MUTATING_KEYWORDS = new Set([
  'INSERT',
  'UPDATE',
  'DELETE',
  'REPLACE',
  'CREATE',
  'DROP',
  'ALTER',
  'VACUUM',
  'REINDEX',
]);

/** Heuristic used to decide whether a failed multi-statement batch needs rollback. */
export function isMutatingSql(sql: string): boolean {
  const keywords = collectKeywords(sql, 32);
  if (keywords.length === 0) return false;
  if (MUTATING_KEYWORDS.has(keywords[0])) return true;
  if (keywords[0] === 'WITH') {
    return keywords.some((keyword, index) => index > 0 && ['INSERT', 'UPDATE', 'DELETE', 'REPLACE'].includes(keyword));
  }
  return false;
}

/** True when a statement modifies rows (used to read sqlite3_changes()). */
export function isDmlStatement(sql: string): boolean {
  const keywords = collectKeywords(sql, 32);
  const first = keywords[0] ?? '';
  if (['INSERT', 'UPDATE', 'DELETE', 'REPLACE'].includes(first)) return true;
  if (first === 'WITH') {
    return keywords.some((keyword) => ['INSERT', 'UPDATE', 'DELETE', 'REPLACE'].includes(keyword));
  }
  return false;
}