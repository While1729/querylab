import {
  CircleAlert,
  Code2,
  Eraser,
  Loader2,
  Play,
  Sparkles,
  Star,
} from 'lucide-react';
import { getSampleDataset } from '../data/samples';
import type { SampleQuery } from '../data/samples';
import { isFavoriteSql } from '../lib/history';
import type { QueryLabClientError } from '../lib/queryClient';
import type {
  FavoriteQuery,
  LastRun,
  ResultView,
  SchemaSnapshot,
} from '../lib/types';
import { cn } from '../lib/ui';
import type { ToastTone } from '../lib/ui';
import { ResultPanel } from './ResultPanel';
import { SqlEditor } from './SqlEditor';

interface WorkbenchProps {
  schema: SchemaSnapshot;
  activeSampleId: string | null;
  sql: string;
  isRunning: boolean;
  error: QueryLabClientError | null;
  lastRun: LastRun | null;
  resultView: ResultView;
  favorites: FavoriteQuery[];
  onSqlChange: (value: string) => void;
  onRun: () => void;
  onPresetSelect: (preset: SampleQuery) => void;
  onToggleFavorite: () => void;
  onResultViewChange: (view: ResultView) => void;
  onNotify: (message: string, tone?: ToastTone) => void;
}

export function Workbench({
  schema,
  activeSampleId,
  sql,
  isRunning,
  error,
  lastRun,
  resultView,
  favorites,
  onSqlChange,
  onRun,
  onPresetSelect,
  onToggleFavorite,
  onResultViewChange,
  onNotify,
}: WorkbenchProps) {
  const activeSample = activeSampleId ? getSampleDataset(activeSampleId) : undefined;
  const trimmedSql = sql.trim();
  const saved = trimmedSql ? isFavoriteSql(favorites, sql) : false;
  const tabs = schema.tables;
  const placeholders = tabs.map((table) => table.name).slice(0, 4).join(', ');

  return (
    <div className="ql-paper-grid min-h-full">
      <div className="mx-auto w-full max-w-[1180px] space-y-4 px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
        {activeSample && (
          <div className="flex flex-wrap items-center gap-2" data-testid="preset-row">
            <span className="mr-1 inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-400">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              Presets
            </span>
            {activeSample.queries.map((preset) => {
              const active = trimmedSql === preset.sql.trim();
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onPresetSelect(preset)}
                  disabled={isRunning}
                  data-testid={`preset-chip-${preset.id}`}
                  aria-pressed={active}
                  title={preset.description}
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[11.5px] font-medium transition disabled:cursor-not-allowed disabled:opacity-60',
                    active
                      ? 'border-brand-900 bg-brand-900 text-white shadow-sm'
                      : 'border-line bg-white/85 text-ink-600 hover:border-brand-300 hover:bg-white hover:text-ink-950',
                  )}
                >
                  {active && <span className="h-1.5 w-1.5 rounded-full bg-brand-300" />}
                  {preset.title}
                </button>
              );
            })}
          </div>
        )}

        <section className="ql-card overflow-hidden" data-testid="editor-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/80 px-4 py-2.5 sm:px-5">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                <Code2 className="h-3.5 w-3.5" />
              </span>
              <h2 className="text-[13px] font-semibold text-ink-950">SQL editor</h2>
              <span className="hidden items-center gap-1.5 rounded-full border border-line bg-paper px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-ink-500 sm:inline-flex">
                SQLite WASM
              </span>
            </div>
            <p className="hidden text-[11px] text-ink-400 md:block">
              {activeSample ? `Sample: ${activeSample.title}` : tabs.length > 0 ? `Tables: ${placeholders}${tabs.length > 4 ? '…' : ''}` : 'Multi-statement SQL supported'}
              {' · '}press Ctrl/⌘ + Enter to run
            </p>
          </div>

          <div className="relative bg-brand-950">
            <SqlEditor
              value={sql}
              onChange={onSqlChange}
              onRun={onRun}
              schema={schema}
              errorLine={error?.line ?? null}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/80 bg-white px-3 py-2.5 sm:px-4">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleFavorite}
                disabled={!trimmedSql}
                aria-pressed={saved}
                data-testid="favorite-toggle"
                title={saved ? 'Remove this query from saved queries' : 'Save this query for later'}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11.5px] font-medium transition disabled:cursor-not-allowed disabled:opacity-40',
                  saved
                    ? 'border-amber-200 bg-amber-50 text-amber-700'
                    : 'border-line bg-white text-ink-600 hover:border-amber-200 hover:text-amber-700',
                )}
              >
                <Star className={cn('h-3.5 w-3.5', saved && 'fill-amber-400 text-amber-500')} />
                {saved ? 'Saved' : 'Save query'}
              </button>
              <button
                type="button"
                onClick={() => onSqlChange('')}
                disabled={!trimmedSql}
                data-testid="clear-editor-btn"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 text-[11.5px] font-medium text-ink-600 transition hover:border-ink-300 hover:text-ink-900 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Eraser className="h-3.5 w-3.5" />
                Clear
              </button>
            </div>

            <div className="flex items-center gap-2">
              {isRunning && (
                <span className="hidden items-center gap-1.5 font-mono text-[10.5px] text-ink-400 sm:inline-flex">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  executing locally…
                </span>
              )}
              <button
                type="button"
                onClick={onRun}
                disabled={isRunning || !trimmedSql}
                data-testid="run-query-btn"
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-900 px-4 text-[13px] font-semibold text-white shadow-glow transition hover:bg-brand-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isRunning ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5 fill-current" />
                )}
                {isRunning ? 'Running…' : 'Run query'}
                <span className="ql-kbd hidden sm:inline-flex">Ctrl ↵</span>
              </button>
            </div>
          </div>
        </section>

        {error && (
          <div
            role="alert"
            data-testid="sql-error"
            className="ql-toast-enter flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-red-900 shadow-sm"
          >
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600">
              <CircleAlert className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[13px] font-semibold">Query failed</p>
                {typeof error.line === 'number' && (
                  <span
                    className="rounded-md bg-red-100 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-red-700"
                    data-testid="sql-error-line"
                  >
                    Line {error.line}
                    {typeof error.column === 'number' ? `, col ${error.column}` : ''}
                  </span>
                )}
                {error.statementIndex !== undefined && error.statementIndex > 0 && (
                  <span className="rounded-md bg-red-100/70 px-2 py-0.5 font-mono text-[10.5px] text-red-700">
                    Statement #{error.statementIndex + 1}
                  </span>
                )}
                {error.rolledBack && (
                  <span
                    className="rounded-md border border-amber-300/70 bg-amber-50 px-2 py-0.5 text-[10.5px] font-medium text-amber-800"
                    data-testid="sql-error-rollback"
                  >
                    Changes rolled back
                  </span>
                )}
              </div>
              <p
                className="mt-1 break-words font-mono text-[12px] leading-relaxed text-red-800"
                data-testid="sql-error-message"
              >
                {error.message}
              </p>
              {error.statement && (
                <details className="mt-2 text-[11.5px] text-red-800/85">
                  <summary className="cursor-pointer select-none font-medium">Show failing statement</summary>
                  <pre className="ql-scroll mt-1.5 overflow-x-auto whitespace-pre-wrap rounded-lg border border-red-200/70 bg-white/75 p-2.5 font-mono text-[11px] leading-relaxed">
                    {error.statement}
                  </pre>
                </details>
              )}
            </div>
          </div>
        )}

        <ResultPanel
          lastRun={lastRun}
          resultView={resultView}
          onResultViewChange={onResultViewChange}
          onNotify={onNotify}
        />
      </div>
    </div>
  );
}