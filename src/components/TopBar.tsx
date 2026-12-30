import { ChevronRight, History, Menu, RotateCcw, ShieldCheck } from 'lucide-react';
import { GithubMark } from './icons';

interface TopBarProps {
  hasWorkspace: boolean;
  sourceLabel: string;
  tableCount: number;
  historyCount: number;
  onMenuClick: () => void;
  onOpenHistory: () => void;
  onReset: () => void;
}

const REPO_URL = import.meta.env.VITE_REPO_URL;

export function TopBar({
  hasWorkspace,
  sourceLabel,
  tableCount,
  historyCount,
  onMenuClick,
  onOpenHistory,
  onReset,
}: TopBarProps) {
  return (
    <header className="relative z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-line/80 bg-paper/85 px-3 backdrop-blur-md sm:px-5 lg:px-6">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onMenuClick}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-white/80 text-ink-600 transition hover:border-brand-300 hover:text-ink-900 lg:hidden"
          aria-label="Open sidebar"
        >
          <Menu className="h-4 w-4" />
        </button>

        <nav className="flex min-w-0 items-center gap-1.5 text-sm" aria-label="Breadcrumb">
          <span className="hidden font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-400 sm:inline">
            Workspace
          </span>
          <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-ink-300 sm:block" />
          <span className="truncate font-semibold text-ink-900" data-testid="workspace-title">
            {hasWorkspace ? sourceLabel : 'Overview'}
          </span>
          {hasWorkspace && (
            <span className="ml-1.5 hidden items-center gap-1.5 rounded-full border border-line bg-white/75 px-2.5 py-1 text-[10.5px] font-medium text-ink-500 md:inline-flex">
              <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-brand-500" />
              {tableCount} {tableCount === 1 ? 'table' : 'tables'} · in-memory
            </span>
          )}
        </nav>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <span
          className="hidden items-center gap-1.5 rounded-full border border-brand-200/80 bg-brand-50/85 px-3 py-1.5 text-[11px] font-medium text-brand-800 sm:inline-flex"
          title="QueryLab has no backend. Your files and queries never leave this browser tab."
        >
          <ShieldCheck className="h-3.5 w-3.5 text-brand-600" />
          <span className="hidden xl:inline">0 bytes uploaded</span>
          <span className="xl:hidden">100% local</span>
        </span>

        {REPO_URL && (
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer noopener"
            className="hidden h-9 items-center gap-1.5 rounded-xl border border-line bg-white/80 px-3 text-xs font-medium text-ink-600 transition hover:border-ink-300 hover:text-ink-900 sm:inline-flex"
          >
            <GithubMark className="h-3.5 w-3.5" />
            GitHub
          </a>
        )}

        <button
          type="button"
          onClick={onOpenHistory}
          data-testid="open-history"
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-white/80 px-2.5 text-xs font-medium text-ink-600 transition hover:border-brand-300 hover:text-ink-900 sm:px-3"
          title="Query history & favorites"
        >
          <History className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">History</span>
          {historyCount > 0 && (
            <span className="rounded-full bg-paper px-1.5 py-0.5 font-mono text-[10px] leading-none text-ink-500">
              {historyCount > 99 ? '99+' : historyCount}
            </span>
          )}
        </button>

        {hasWorkspace && (
          <button
            type="button"
            onClick={onReset}
            data-testid="reset-workspace"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-white/80 px-2.5 text-xs font-medium text-ink-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 sm:px-3"
            title="Clear tables and start over"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">New</span>
          </button>
        )}
      </div>
    </header>
  );
}