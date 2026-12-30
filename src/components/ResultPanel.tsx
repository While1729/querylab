import { useEffect, useMemo, useState } from 'react';
import type { ComponentType } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock3,
  FileJson,
  FileSpreadsheet,
  FileText,
  Info,
  LineChart,
  PieChart,
  Rows3,
  ScatterChart,
  Table2,
} from 'lucide-react';
import { buildDefaultChartConfig, prepareChartData, resolveChartConfig } from '../lib/chartData';
import { downloadText } from '../lib/download';
import {
  exportFileName,
  toCsv,
  toJson,
  toMarkdownReport,
} from '../lib/export';
import type { ExportFormat } from '../lib/export';
import { formatDuration, formatNumber, formatTimeOfDay } from '../lib/format';
import type {
  ChartConfig,
  ChartType,
  LastRun,
  QueryResultSet,
  ResultView,
} from '../lib/types';
import { cn } from '../lib/ui';
import type { ToastTone } from '../lib/ui';
import { ChartView } from './ChartView';
import { ResultTable } from './ResultTable';

interface ResultPanelProps {
  lastRun: LastRun | null;
  resultView: ResultView;
  onResultViewChange: (view: ResultView) => void;
  onNotify: (message: string, tone?: ToastTone) => void;
}

const CHART_TYPES: Array<{ type: ChartType; label: string; Icon: ComponentType<{ className?: string }> }> = [
  { type: 'bar', label: 'Bar', Icon: BarChart3 },
  { type: 'line', label: 'Line', Icon: LineChart },
  { type: 'scatter', label: 'Scatter', Icon: ScatterChart },
  { type: 'pie', label: 'Pie', Icon: PieChart },
];

const EXPORT_BUTTONS: Array<{ format: ExportFormat; label: string; Icon: ComponentType<{ className?: string }> }> = [
  { format: 'csv', label: 'CSV', Icon: FileSpreadsheet },
  { format: 'json', label: 'JSON', Icon: FileJson },
  { format: 'markdown', label: 'Markdown', Icon: FileText },
];

type RowsResultSet = QueryResultSet & { kind: 'rows' };

function hasRows(result: QueryResultSet | null | undefined): result is RowsResultSet {
  return Boolean(result && result.kind === 'rows' && result.columns.length > 0);
}

export function ResultPanel({ lastRun, resultView, onResultViewChange, onNotify }: ResultPanelProps) {
  const resultSets = useMemo(() => lastRun?.summary.results ?? [], [lastRun]);

  const preferredIndex = useMemo(() => {
    for (let index = resultSets.length - 1; index >= 0; index -= 1) {
      if (hasRows(resultSets[index])) return index;
    }
    return Math.max(0, resultSets.length - 1);
  }, [resultSets]);

  const [selectedIndex, setSelectedIndex] = useState(preferredIndex);
  useEffect(() => {
    setSelectedIndex(preferredIndex);
  }, [preferredIndex, lastRun]);

  const safeIndex = Math.min(selectedIndex, Math.max(0, resultSets.length - 1));
  const result: QueryResultSet | null = resultSets[safeIndex] ?? null;
  const resultIsRows = hasRows(result);

  const [chartConfig, setChartConfig] = useState<ChartConfig | null>(null);
  useEffect(() => {
    if (hasRows(result)) {
      const current = result;
      setChartConfig((previous) => resolveChartConfig(current, previous ?? undefined));
    } else {
      setChartConfig(null);
    }
  }, [result]);

  const prepared = useMemo(() => {
    if (!resultIsRows || !result || !chartConfig) return null;
    return prepareChartData(result, chartConfig);
  }, [result, resultIsRows, chartConfig]);

  const updateChartConfig = (patch: Partial<ChartConfig>) => {
    if (!resultIsRows || !result) return;
    setChartConfig((previous) => ({
      ...(previous ?? buildDefaultChartConfig(result)),
      ...patch,
    }));
  };

  const handleExport = (format: ExportFormat) => {
    if (!resultIsRows || !result) return;
    const now = new Date();
    const filename = exportFileName(format, now);
    const elapsedMs = result.durationMs;
    if (format === 'csv') {
      downloadText(filename, toCsv(result, { bom: true }), 'text/csv;charset=utf-8');
    } else if (format === 'json') {
      downloadText(filename, toJson(result), 'application/json;charset=utf-8');
    } else {
      downloadText(
        filename,
        toMarkdownReport(result, { generatedAt: now, elapsedMs }),
        'text/markdown;charset=utf-8',
      );
    }
    onNotify(`Exported ${filename}`, 'success');
  };

  if (!lastRun || !result) {
    return (
      <section className="ql-card overflow-hidden" data-testid="result-panel">
        <div className="flex items-center justify-between border-b border-line/80 px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <h2 className="text-sm font-semibold text-ink-950">Results</h2>
            <span className="rounded-full border border-line bg-paper/70 px-2.5 py-1 text-[10.5px] text-ink-400">
              waiting for a run
            </span>
          </div>
        </div>
        <div
          className="flex flex-col items-center justify-center px-6 py-14 text-center"
          data-testid="result-placeholder"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-paper text-ink-300">
            <Rows3 className="h-5 w-5" />
          </span>
          <p className="mt-3 text-sm font-medium text-ink-700">Your results will appear here</p>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-ink-400">
            Write a query above and press <kbd className="rounded border border-line bg-white px-1.5 py-0.5 font-mono text-[10px] text-ink-500">Ctrl</kbd>{' '}
            + <kbd className="rounded border border-line bg-white px-1.5 py-0.5 font-mono text-[10px] text-ink-500">Enter</kbd>{' '}
            — tables, charts, and exports will land right here.
          </p>
        </div>
      </section>
    );
  }

  const chartMode = resultView === 'chart' && resultIsRows;
  const showResultTabs = resultSets.length > 1;

  return (
    <section className="ql-card overflow-hidden" data-testid="result-panel">
      <div className="border-b border-line/80 px-4 pb-3.5 pt-3.5 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-ink-950">Results</h2>
            {resultIsRows ? (
              <span
                className="rounded-full border border-brand-200/70 bg-brand-50/80 px-2.5 py-1 font-mono text-[10.5px] font-medium text-brand-800"
                data-testid="result-row-count"
              >
                {formatNumber(result.rowCount)} {result.rowCount === 1 ? 'row' : 'rows'}
                {result.truncated ? '+' : ''}
              </span>
            ) : (
              <span className="rounded-full border border-brand-200/70 bg-brand-50/80 px-2.5 py-1 text-[10.5px] font-medium text-brand-800">
                statement executed
              </span>
            )}
            <span
              className="inline-flex items-center gap-1 font-mono text-[10.5px] text-ink-400"
              data-testid="query-elapsed"
              title="Total execution time reported by SQLite"
            >
              <Clock3 className="h-3 w-3" />
              {formatDuration(lastRun.summary.elapsedMs)}
            </span>
          </div>

          <div className="inline-flex rounded-xl bg-paper p-1" role="tablist" aria-label="Result view">
            <button
              type="button"
              role="tab"
              aria-selected={!chartMode}
              data-testid="view-table"
              onClick={() => onResultViewChange('table')}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[11.5px] font-semibold transition',
                !chartMode
                  ? 'bg-white text-ink-950 shadow-sm'
                  : 'text-ink-500 hover:text-ink-800',
              )}
            >
              <Table2 className="h-3.5 w-3.5" />
              Table
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={chartMode}
              disabled={!resultIsRows}
              data-testid="view-chart"
              onClick={() => onResultViewChange('chart')}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[11.5px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-40',
                chartMode
                  ? 'bg-white text-ink-950 shadow-sm'
                  : 'text-ink-500 hover:text-ink-800',
              )}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Chart
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {showResultTabs ? (
              <div
                className="flex flex-wrap items-center gap-1.5"
                role="tablist"
                aria-label="Statement results"
              >
                {resultSets.map((item, index) => (
                  <button
                    key={`${item.statementIndex}-${index}`}
                    type="button"
                    role="tab"
                    aria-selected={index === safeIndex}
                    data-testid={`result-tab-${index}`}
                    title={item.statement.trim().split('\n')[0]}
                    onClick={() => setSelectedIndex(index)}
                    className={cn(
                      'inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition',
                      index === safeIndex
                        ? 'border-brand-300 bg-brand-50 text-brand-900'
                        : 'border-line bg-white text-ink-500 hover:border-ink-300 hover:text-ink-800',
                    )}
                  >
                    <span className="font-mono text-[10px] opacity-55">#{index + 1}</span>
                    {item.kind === 'rows'
                      ? `${formatNumber(item.rows.length)} ${item.rows.length === 1 ? 'row' : 'rows'}`
                      : 'OK'}
                  </button>
                ))}
              </div>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-400">
                <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
                Executed at {formatTimeOfDay(lastRun.executedAt)} · statement took{' '}
                <span className="font-mono">{formatDuration(result.durationMs)}</span>
              </span>
            )}
          </div>

          {resultIsRows && (
            <div className="flex items-center gap-1.5" aria-label="Export result">
              <span className="mr-0.5 hidden text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-400 sm:inline">
                Export
              </span>
              {EXPORT_BUTTONS.map(({ format, label, Icon }) => (
                <button
                  key={format}
                  type="button"
                  onClick={() => handleExport(format)}
                  data-testid={`export-${format}`}
                  title={`Export result as ${label}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 text-[11.5px] font-medium text-ink-700 transition hover:border-brand-300 hover:bg-brand-50/60 hover:text-ink-950 active:scale-[0.98]"
                >
                  <Icon className="h-3.5 w-3.5 text-ink-400" />
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {resultIsRows && result.truncated && (
        <div
          className="mx-4 mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-800 sm:mx-5"
          data-testid="truncated-banner"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Showing the first {formatNumber(result.rows.length)} rows of a larger result to keep the browser
            responsive. Add a <code className="font-mono text-[11px]">LIMIT</code> or aggregate in SQL for precise
            totals.
          </span>
        </div>
      )}

      <div className="p-4 sm:p-5" data-testid="result-body">
        {!resultIsRows ? (
          <div
            className="flex flex-col items-start gap-2 rounded-xl border border-brand-200/70 bg-brand-50/50 px-4 py-6"
            data-testid="ok-result"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-ink-900">
              <CheckCircle2 className="h-4.5 w-4.5 text-brand-600" />
              Statement executed successfully
            </div>
            <p className="text-[12.5px] leading-relaxed text-ink-600">
              {result.message || 'The statement completed without returning rows.'}
              {result.affectedRows > 0 && (
                <>
                  {' '}
                  <span className="font-medium text-ink-800">
                    {formatNumber(result.affectedRows)} {result.affectedRows === 1 ? 'row' : 'rows'} affected.
                  </span>
                </>
              )}
            </p>
            <p className="font-mono text-[11px] text-ink-400">
              {result.statement.trim()}
            </p>
          </div>
        ) : chartMode ? (
          <div data-testid="chart-panel">
            <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
              <div>
                <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-400">
                  Chart type
                </span>
                <div className="inline-flex rounded-xl bg-paper p-1" role="group" aria-label="Chart type">
                  {CHART_TYPES.map(({ type, label, Icon }) => {
                    const active = chartConfig?.type === type;
                    return (
                      <button
                        key={type}
                        type="button"
                        data-testid={`chart-type-${type}`}
                        aria-pressed={active}
                        onClick={() => updateChartConfig({ type })}
                        className={cn(
                          'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[11.5px] font-semibold transition sm:px-3',
                          active
                            ? 'bg-white text-ink-950 shadow-sm'
                            : 'text-ink-500 hover:text-ink-800',
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block min-w-[128px] flex-1 sm:flex-none">
                <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-400">
                  X axis
                </span>
                <select
                  data-testid="chart-x-select"
                  aria-label="X axis"
                  value={chartConfig?.x ?? ''}
                  onChange={(event) => updateChartConfig({ x: event.target.value })}
                  className="h-10 w-full rounded-xl border border-line bg-white px-3 pr-8 text-[12.5px] font-medium text-ink-800 outline-none transition focus:border-brand-400 sm:w-[168px]"
                >
                  {result.columns.map((column, index) => (
                    <option key={`${column}-${index}`} value={column}>
                      {column}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block min-w-[128px] flex-1 sm:flex-none">
                <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-400">
                  Y axis <span className="normal-case tracking-normal text-ink-300">(numeric)</span>
                </span>
                <select
                  data-testid="chart-y-select"
                  aria-label="Y axis"
                  value={chartConfig?.y ?? ''}
                  onChange={(event) => updateChartConfig({ y: event.target.value })}
                  className="h-10 w-full rounded-xl border border-line bg-white px-3 pr-8 text-[12.5px] font-medium text-ink-800 outline-none transition focus:border-brand-400 sm:w-[168px]"
                >
                  {result.columns.map((column, index) => (
                    <option key={`${column}-${index}`} value={column}>
                      {column}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="mt-4 rounded-2xl border border-line/80 bg-white p-2 sm:p-3">
              {chartConfig && prepared ? (
                <ChartView data={prepared} xLabel={chartConfig.x} yLabel={chartConfig.y} />
              ) : null}
            </div>

            {prepared && prepared.notes.length > 0 && (
              <ul className="mt-3 space-y-1.5" data-testid="chart-notes">
                {prepared.notes.map((note) => (
                  <li key={note} className="flex items-start gap-2 text-[11.5px] leading-relaxed text-ink-500">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-300" />
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            )}

            <p className="mt-3 text-[11px] text-ink-400">
              Rendered as SVG in your browser · plotted from {formatNumber(result.rowCount)} query{' '}
              {result.rowCount === 1 ? 'row' : 'rows'} · NULL and non-numeric Y values are skipped
            </p>
          </div>
        ) : (
          <ResultTable result={result} />
        )}
      </div>
    </section>
  );
}