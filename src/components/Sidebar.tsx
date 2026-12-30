import { useEffect, useRef, useState } from 'react';
import type { ComponentType } from 'react';
import {
  ChevronRight,
  Database,
  GraduationCap,
  Loader2,
  ShieldCheck,
  ShoppingBag,
  Table2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { getSampleDatasets } from '../data/samples';
import type { SampleIcon } from '../data/samples';
import { formatNumber } from '../lib/format';
import { cn } from '../lib/ui';
import type { ColumnType, SchemaSnapshot, TableInfo } from '../lib/types';
import { BrandMark, GithubMark } from './icons';

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  schema: SchemaSnapshot;
  activeSampleId: string | null;
  engineReady: boolean;
  busy: boolean;
  onBrowse: () => void;
  onLoadSample: (sampleId: string) => void;
  onPreviewTable: (table: TableInfo) => void;
  onCountTable: (table: TableInfo) => void;
  onDropTable: (name: string) => void;
}

const COLUMN_TYPE_STYLES: Record<ColumnType, string> = {
  INTEGER: 'border-amber-300/20 bg-amber-400/10 text-amber-300',
  REAL: 'border-sky-300/20 bg-sky-400/10 text-sky-300',
  TEXT: 'border-slate-300/15 bg-slate-300/10 text-slate-300',
  BOOLEAN: 'border-violet-300/20 bg-violet-400/10 text-violet-300',
  DATE: 'border-emerald-300/20 bg-emerald-400/10 text-emerald-300',
  DATETIME: 'border-emerald-300/20 bg-emerald-400/10 text-emerald-300',
};

const SAMPLE_TONES: Record<SampleIcon, { Icon: ComponentType<{ className?: string }>; box: string }> = {
  orders: { Icon: ShoppingBag, box: 'bg-amber-400/15 text-amber-300' },
  github: { Icon: GithubMark, box: 'bg-brand-400/15 text-brand-200' },
  scores: { Icon: GraduationCap, box: 'bg-sky-400/15 text-sky-300' },
};

const SAMPLES = getSampleDatasets();

export function Sidebar({
  open,
  onClose,
  schema,
  activeSampleId,
  engineReady,
  busy,
  onBrowse,
  onLoadSample,
  onPreviewTable,
  onCountTable,
  onDropTable,
}: SidebarProps) {
  const [expanded, setExpanded] = useState<Set<string>>(() =>
    schema.tables[0] ? new Set([schema.tables[0].name]) : new Set(),
  );
  const tableNamesRef = useRef(schema.tables.map((table) => table.name).join('|'));

  useEffect(() => {
    const namesKey = schema.tables.map((table) => table.name).join('|');
    if (namesKey === tableNamesRef.current) return;
    tableNamesRef.current = namesKey;
    setExpanded((previous) => {
      const next = new Set<string>();
      for (const name of previous) {
        if (schema.tables.some((table) => table.name === name)) next.add(name);
      }
      if (next.size === 0 && schema.tables[0]) next.add(schema.tables[0].name);
      return next;
    });
  }, [schema]);

  const toggleTable = (name: string) => {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  return (
    <aside
      data-testid="sidebar"
      className={cn(
        'fixed inset-y-0 left-0 z-40 flex w-[292px] max-w-[86vw] shrink-0 flex-col overflow-hidden border-r border-white/[0.06] bg-brand-950 text-brand-50 transition-transform duration-300 ease-out lg:static lg:z-auto lg:translate-x-0',
        open ? 'translate-x-0 shadow-lift' : '-translate-x-full',
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(120%_100%_at_0%_0%,rgba(62,164,127,0.22),transparent_62%)]"
      />
      <div className="relative flex items-center justify-between gap-2 px-5 pb-4 pt-5">
        <div className="flex min-w-0 items-center gap-3">
          <BrandMark className="h-10 w-10 shrink-0 rounded-[13px] shadow-[0_10px_28px_-10px_rgba(0,0,0,0.7)]" />
          <div className="min-w-0">
            <div className="text-[19px] font-semibold leading-none tracking-[-0.02em] text-white">
              Query<span className="text-brand-300">Lab</span>
            </div>
            <div className="mt-1.5 font-mono text-[9.5px] uppercase tracking-[0.2em] text-brand-200/55">
              local SQL canvas
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-brand-100/60 transition hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="ql-dark-scroll relative flex-1 space-y-6 overflow-y-auto px-4 pb-5 pt-2">
        <button
          type="button"
          onClick={onBrowse}
          disabled={!engineReady || busy}
          data-testid="sidebar-dropzone"
          className="group flex w-full items-center gap-3 rounded-2xl border border-dashed border-white/15 bg-white/[0.035] p-3 text-left transition hover:border-brand-300/50 hover:bg-white/[0.07] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-400/15 text-brand-200 transition group-hover:bg-brand-400/25">
            <Upload className="h-[18px] w-[18px]" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-medium text-white">Add data</span>
            <span className="mt-0.5 block text-[11px] leading-snug text-brand-100/50">
              Drop or browse · CSV, JSON, SQLite
            </span>
          </span>
          <span className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[9.5px] uppercase tracking-wider text-brand-100/45">
            100 MB
          </span>
        </button>

        <section aria-label="Schema Explorer">
          <div className="mb-2.5 flex items-center justify-between px-1">
            <h2 className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-brand-200/55">
              Schema Explorer
            </h2>
            <span className="rounded-full bg-white/[0.07] px-2 py-0.5 font-mono text-[10px] text-brand-100/60">
              {schema.tables.length}
            </span>
          </div>

          {schema.tables.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-5 text-center">
              <Database className="mx-auto h-5 w-5 text-brand-200/35" />
              <p className="mt-2 text-[12px] font-medium text-brand-50/75">No tables yet</p>
              <p className="mt-1 text-[11px] leading-relaxed text-brand-100/40">
                Import a file or pick a sample below. Tables appear here with inferred column types.
              </p>
            </div>
          ) : (
            <div className="space-y-2" data-testid="schema-list">
              {schema.tables.map((table) => {
                const isExpanded = expanded.has(table.name);
                return (
                  <div
                    key={table.name}
                    data-testid={`table-card-${table.name}`}
                    className={cn(
                      'overflow-hidden rounded-xl border bg-white/[0.035] transition',
                      isExpanded ? 'border-white/15 bg-white/[0.055]' : 'border-white/[0.08] hover:border-white/15',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => toggleTable(table.name)}
                      aria-expanded={isExpanded}
                      className="flex w-full items-center gap-2 px-2.5 py-2.5 text-left"
                    >
                      <ChevronRight
                        className={cn(
                          'h-3.5 w-3.5 shrink-0 text-brand-200/45 transition-transform duration-200',
                          isExpanded && 'rotate-90',
                        )}
                      />
                      <Table2 className="h-4 w-4 shrink-0 text-brand-300/80" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-mono text-[12.5px] font-medium text-white" title={table.name}>
                          {table.name}
                        </span>
                        <span className="mt-0.5 block text-[10.5px] text-brand-100/45">
                          {table.kind === 'view' ? 'view' : `${formatNumber(table.rowCount)} rows`} · {table.columns.length}{' '}
                          cols
                        </span>
                      </span>
                    </button>

                    {isExpanded && (
                      <div className="border-t border-white/[0.07] px-3 pb-3 pt-2.5">
                        <ul className="space-y-1.5">
                          {table.columns.map((column) => (
                            <li key={column.name} className="flex items-center justify-between gap-2">
                              <span
                                className="min-w-0 truncate font-mono text-[11.5px] text-brand-50/75"
                                title={`${column.name} · ${column.type}${column.nullable ? ' · nullable' : ''}`}
                              >
                                {column.name}
                              </span>
                              <span
                                className={cn(
                                  'shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider',
                                  COLUMN_TYPE_STYLES[column.type],
                                )}
                              >
                                {column.type}
                              </span>
                            </li>
                          ))}
                        </ul>
                        <div className="mt-3 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onPreviewTable(table)}
                            disabled={busy}
                            data-testid={`preview-table-${table.name}`}
                            className="flex-1 rounded-lg border border-white/10 bg-white/[0.05] px-2 py-1.5 text-[11px] font-medium text-brand-50/80 transition hover:border-brand-300/40 hover:bg-brand-400/15 hover:text-white disabled:opacity-50"
                          >
                            Preview 100
                          </button>
                          <button
                            type="button"
                            onClick={() => onCountTable(table)}
                            disabled={busy}
                            className="rounded-lg border border-white/10 bg-white/[0.05] px-2 py-1.5 text-[11px] font-medium text-brand-50/80 transition hover:border-brand-300/40 hover:bg-brand-400/15 hover:text-white disabled:opacity-50"
                          >
                            Count
                          </button>
                          <button
                            type="button"
                            onClick={() => onDropTable(table.name)}
                            disabled={busy}
                            aria-label={`Drop ${table.name}`}
                            title="Drop from in-memory database"
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-brand-100/45 transition hover:border-red-400/30 hover:bg-red-400/10 hover:text-red-300 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section aria-label="Sample datasets">
          <div className="mb-2.5 flex items-center justify-between px-1">
            <h2 className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-brand-200/55">
              Sample datasets
            </h2>
            <span className="text-[10px] text-brand-100/35">1-click load</span>
          </div>
          <div className="space-y-2">
            {SAMPLES.map((sample) => {
              const tone = SAMPLE_TONES[sample.icon];
              const isActive = activeSampleId === sample.id;
              return (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => onLoadSample(sample.id)}
                  disabled={!engineReady || busy}
                  data-testid={`sidebar-sample-${sample.id}`}
                  className={cn(
                    'group flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition disabled:cursor-not-allowed disabled:opacity-50',
                    isActive
                      ? 'border-brand-300/45 bg-brand-400/10'
                      : 'border-white/[0.08] bg-white/[0.025] hover:border-white/20 hover:bg-white/[0.06]',
                  )}
                >
                  <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', tone.box)}>
                    {busy && isActive ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <tone.Icon className="h-[17px] w-[17px]" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-[12.5px] font-medium text-white">{sample.title}</span>
                      {isActive && (
                        <span className="shrink-0 rounded-full bg-brand-300/20 px-1.5 py-0.5 text-[8.5px] font-semibold uppercase tracking-wider text-brand-200">
                          Loaded
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block truncate text-[10.5px] text-brand-100/45">{sample.tagline}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      <div className="relative border-t border-white/[0.07] px-5 py-4">
        <div className="flex gap-2.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-300" />
          <div>
            <p className="text-[11.5px] font-medium text-brand-50/85">Private by default</p>
            <p className="mt-1 text-[10.5px] leading-relaxed text-brand-100/45">
              Files are decoded in a local Web Worker and kept in memory. Close the tab and it&apos;s gone.
            </p>
          </div>
        </div>
      </div>
    </aside>
  );
}