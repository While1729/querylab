/** Best-effort mapping of SQLite error messages back to a line in the editor. */

export interface SqlErrorLocation {
  line: number;
  column?: number;
}

function extractErrorToken(message: string): string | null {
  const near = /near "(.*)": syntax error/.exec(message);
  if (near && near[1]) return near[1];

  const missing = /no such (?:table|column|function|index|view|collation sequence):\s*([^\s]+)/i.exec(message);
  if (missing && missing[1]) {
    // "no such column: users.id" -> try the full reference, then the column part.
    return missing[1].replace(/[;.]+$/, '');
  }

  const duplicate = /duplicate column name:\s*(.+)$/i.exec(message);
  if (duplicate && duplicate[1]) return duplicate[1].trim();

  const alreadyExists = /(?:table|view|index|trigger)\s+(.+?)\s+already exists/i.exec(message);
  if (alreadyExists && alreadyExists[1]) return alreadyExists[1].trim();

  return null;
}

function findOutsideQuotes(source: string, token: string): number {
  const haystack = source.toLowerCase();
  const needle = token.toLowerCase();
  if (!needle) return -1;

  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    if (ch === '-' && source[i + 1] === '-') {
      i += 2;
      while (i < source.length && source[i] !== '\n') i += 1;
      continue;
    }
    if (ch === '/' && source[i + 1] === '*') {
      i += 2;
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) i += 1;
      i += 2;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`' || ch === '[') {
      const close = ch === '[' ? ']' : ch;
      i += 1;
      while (i < source.length) {
        if (source[i] === close) {
          if (ch !== '[' && source[i + 1] === close) {
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }

    if (haystack.startsWith(needle, i)) {
      const before = i === 0 ? '' : haystack[i - 1];
      const after = haystack[i + needle.length] ?? '';
      const wordChar = /[a-z0-9_$]/;
      const tokenStartsWord = wordChar.test(needle[0]);
      const tokenEndsWord = wordChar.test(needle[needle.length - 1]);
      const boundaryOk = (!tokenStartsWord || !wordChar.test(before)) && (!tokenEndsWord || !wordChar.test(after));
      if (boundaryOk) return i;
    }
    i += 1;
  }
  return -1;
}

/**
 * Locates the most likely 1-based editor line for a SQLite error inside a
 * statement that started at `startLine`.
 */
export function locateSqlErrorLine(message: string, statementSql: string, startLine: number): SqlErrorLocation {
  const token = extractErrorToken(message);
  if (!token) return { line: startLine, column: 1 };

  const candidates = [token];
  const stripped = token.replace(/^[`"[]+|[`"\]]+$/g, '');
  if (stripped && stripped !== token) candidates.push(stripped);
  if (token.includes('.')) {
    const lastPart = token.split('.').pop();
    if (lastPart) candidates.push(lastPart);
  }

  let index = -1;
  for (const candidate of candidates) {
    index = findOutsideQuotes(statementSql, candidate);
    if (index >= 0) break;
  }
  if (index < 0) {
    for (const candidate of candidates) {
      index = statementSql.toLowerCase().indexOf(candidate.toLowerCase());
      if (index >= 0) break;
    }
  }
  if (index < 0) return { line: startLine, column: 1 };

  const before = statementSql.slice(0, index);
  const lineOffset = (before.match(/\n/g) ?? []).length;
  const lastNewline = before.lastIndexOf('\n');
  const column = index - lastNewline;
  return { line: startLine + lineOffset, column };
}