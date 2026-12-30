import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Rows3 } from 'lucide-react';
import { formatCellValue, formatNumber } from '../lib/format';
import type { QueryResultSet, SqlCell } from '../lib/types';
import { cn } from '../lib/ui';

const PAGE_SIZES = [50, 100, 250] as const;

interface ResultTableProps {
  result: QueryResultSet;
}

function cellTitle(value: SqlCell): string | undefined {
  if (value === null || value === undefined) return undefined;
  const text = String(value);
  return text.length > 60 ? text : undefined;
}

export function ResultTable({ result }: ResultTableProps) {
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState<number>(100);

  useEffect(() => {
    setPage(0);
  }, [result]);

  const totalRows = result.rows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const startIndex = safePage * pageSize;
  const visibleRows = useMemo(
    () => result.rows.slice(startIndex, startIndex + pageSize),
    [result.rows, startIndex, pageSize],
  );

  const firstShown = totalRows === 0 ? 0 : startIndex + 1;
  const lastShown = Math.min(totalRows, startIndex + pageSize);

  return (
    <div className="flex min-h-0 flex-col">
      <div className="ql-scroll max-h-[540px] overflow-auto rounded-xl border border-line bg-white">
        <table className="w-full min-w-[560px] border-collapse text-left text-[12.5px]" data-testid="result-table">
          <thead className="sticky top-0 z-10 bg-paper/95 backdrop-blur">
            <tr>
              <th className="w-12 border-b border-line px-3 py-2.5 text-right font-mono text-[10px] font-medium uppercase tracking-wider text-ink-400">
                #
              </th>
              {result.columns.map((column, columnIndex) => {
                const numeric = result.columnTypes[columnIndex] === 'number';
                return (
                  <th
                    key={`${column}-${columnIndex}`}
                    scope="col"
                    className={cn(
                      'whitespace-nowrap border-b border-line px-3 py-2.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-500',
                      numeric ? 'text-right' : 'text-left',
                    )}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      {column}
                      <span
                        className={cn(
                          'h-1.5 w-1.5 rounded-full',
                          numeric
                            ? 'bg-brand-500'
                            : result.columnTypes[columnIndex] === 'null'
                              ? 'bg-ink-300'
                              : 'bg-amber-400',
                        )}
                        title={result.columnTypes[columnIndex]}
                      />
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {visibleRows.length === 0 ? (
              <tr data-testid="result-empty">
                <td
                  colSpan={Math.max(1, result.columns.length) + 1}
                  className="px-4 py-12 text-center text-sm text-ink-400"
                >
                  <span className="inline-flex flex-col items-center gap-2">
                    <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-paper text-ink-300">
                      <Rows3 className="h-4.5 w-4.5" />
                    </span>
                    The query succeeded but returned no rows.
                  </span>
                </td>
              </tr>
            ) : (
              visibleRows.map((row, rowOffset) => {
                const rowNumber = startIndex + rowOffset + 1;
                return (
                  <tr
                    key={rowNumber}
                    className={cn(
                      'border-b border-line/60 last:border-b-0 hover:bg-brand-50/45',
                      rowOffset % 2 === 1 && 'bg-paper/35',
                    )}
                  >
                    <td className="px-3 py-2 text-right font-mono text-[10.5px] tabular-nums text-ink-300">
                      {rowNumber}
                    </td>
                    {result.columns.map((column, columnIndex) => {
                      const value = row[columnIndex] ?? null;
                      const numeric = result.columnTypes[columnIndex] === 'number';
                      const isNull = value === null || value === undefined;
                      const display = formatCellValue(value);
                      return (
                        <td
                          key={`${column}-${columnIndex}`}
                          className={cn(
                            'max-w-[300px] truncate px-3 py-2 align-top',
                            numeric
                              ? 'text-right font-mono tabular-nums text-ink-900'
                              : 'text-ink-700',
                          )}
                          title={cellTitle(value)}
                        >
                          {isNull ? (
                            <span className="rounded bg-paper px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-ink-300">
                              NULL
                            </span>
                          ) : (
                            display
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-ink-500">
        <span data-testid="pagination-info" className="font-mono text-[11px] tabular-nums">
          {totalRows === 0
            ? '0 rows'
            : `Rows ${formatNumber(firstShown)}–${formatNumber(lastShown)} of ${formatNumber(totalRows)}`}
        </span>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5">
            <span className="hidden sm:inline">Rows per page</span>
            <select
              value={pageSize}
              onChange={(event) => {
                setPageSize(Number(event.target.value));
                setPage(0);
              }}
              data-testid="page-size-select"
              className="h-8 rounded-lg border border-line bg-white px-2 text-[11.5px] font-medium text-ink-700 outline-none transition focus:border-brand-400"
            >
              {PAGE_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPage(Math.max(0, safePage - 1))}
              disabled={safePage === 0}
              data-testid="pagination-prev"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-white px-2.5 text-[11.5px] font-medium text-ink-700 transition hover:border-brand-300 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <span className="px-1.5 font-mono text-[11px] tabular-nums text-ink-500" data-testid="pagination-page">
              {safePage + 1} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage(Math.min(totalPages - 1, safePage + 1))}
              disabled={safePage >= totalPages - 1}
              data-testid="pagination-next"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-white px-2.5 text-[11.5px] font-medium text-ink-700 transition hover:border-brand-300 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}