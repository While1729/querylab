import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bookmark,
  CheckCircle2,
  Clock3,
  History,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { formatDuration, formatNumber, relativeTime } from '../lib/format';
import { isFavoriteSql, summarizeSql } from '../lib/history';
import type { FavoriteQuery, QueryHistoryEntry } from '../lib/types';
import { cn } from '../lib/ui';

export type LibraryTab = 'history' | 'favorites';

interface HistoryDrawerProps {
  open: boolean;
  tab: LibraryTab;
  history: QueryHistoryEntry[];
  favorites: FavoriteQuery[];
  onTabChange: (tab: LibraryTab) => void;
  onClose: () => void;
  onUseQuery: (sql: string) => void;
  onToggleFavorite: (sql: string) => void;
  onClearHistory: () => void;
}

export function HistoryDrawer({
  open,
  tab,
  history,
  favorites,
  onTabChange,
  onClose,
  onUseQuery,
  onToggleFavorite,
  onClearHistory,
}: HistoryDrawerProps) {
  const [openedAt, setOpenedAt] = useState<number>(() => Date.now());

  useEffect(() => {
    if (!open) return;
    setOpenedAt(Date.now());
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" data-testid="history-drawer">
      <button
        type="button"
        aria-label="Close query library"
        onClick={onClose}
        className="absolute inset-0 bg-ink-950/35 backdrop-blur-[2px]"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Query history and saved queries"
        className="ql-drawer-enter relative flex h-full w-full max-w-[440px] flex-col border-l border-line bg-paper shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line bg-white/70 px-5 py-4">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-brand-600">
              Local library
            </p>
            <h2 className="mt-1 text-[19px] font-semibold tracking-[-0.025em] text-ink-950">
              History &amp; saved queries
            </h2>
            <p className="mt-1 flex items-center gap-1.5 text-[11.5px] text-ink-500">
              <ShieldCheck className="h-3.5 w-3.5 text-brand-600" />
              Stored in this browser only — never synced or uploaded.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-testid="history-close"
            aria-label="Close query library"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-line bg-white text-ink-500 transition hover:border-ink-300 hover:text-ink-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 border-b border-line px-5 py-3">
          <div className="inline-flex rounded-xl bg-white p-1 shadow-sm" role="tablist" aria-label="Query library">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'history'}
              data-testid="history-tab-history"
              onClick={() => onTabChange('history')}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12px] font-semibold transition',
                tab === 'history' ? 'bg-ink-950 text-white' : 'text-ink-500 hover:text-ink-900',
              )}
            >
              <History className="h-3.5 w-3.5" />
              History
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none',
                  tab === 'history' ? 'bg-white/15 text-white/80' : 'bg-paper text-ink-400',
                )}
              >
                {history.length}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'favorites'}
              data-testid="history-tab-favorites"
              onClick={() => onTabChange('favorites')}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12px] font-semibold transition',
                tab === 'favorites' ? 'bg-ink-950 text-white' : 'text-ink-500 hover:text-ink-900',
              )}
            >
              <Bookmark className="h-3.5 w-3.5" />
              Saved
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none',
                  tab === 'favorites' ? 'bg-white/15 text-white/80' : 'bg-paper text-ink-400',
                )}
              >
                {favorites.length}
              </span>
            </button>
          </div>

          {tab === 'history' && history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              data-testid="clear-history-btn"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[11.5px] font-medium text-ink-500 transition hover:bg-red-50 hover:text-red-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          )}
        </div>

        <div className="ql-scroll flex-1 overflow-y-auto px-4 py-4">
          {tab === 'history' ? (
            history.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-16 text-center" data-testid="history-empty">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-line bg-white text-ink-300 shadow-sm">
                  <History className="h-5 w-5" />
                </span>
                <p className="mt-3 text-sm font-medium text-ink-700">No query history yet</p>
                <p className="mt-1 max-w-[260px] text-xs leading-relaxed text-ink-400">
                  Every query you run is recorded here with its timing and status. History never leaves this browser.
                </p>
              </div>
            ) : (
              <ul className="space-y-2.5" data-testid="history-list">
                {history.map((entry, index) => {
                  const saved = isFavoriteSql(favorites, entry.sql);
                  const success = entry.status === 'success';
                  return (
                    <li
                      key={entry.id}
                      className="group rounded-2xl border border-line bg-white p-3.5 shadow-card transition hover:border-brand-300"
                    >
                      <div className="flex items-start gap-2">
                        <button
                          type="button"
                          onClick={() => onUseQuery(entry.sql)}
                          data-testid={`history-load-${index}`}
                          className="min-w-0 flex-1 text-left"
                          title="Open this query in the SQL editor"
                        >
                          <pre className="ql-scroll max-h-[68px] overflow-hidden whitespace-pre-wrap break-words font-mono text-[11.5px] leading-[1.6] text-ink-800">
                            {summarizeSql(entry.sql, 240)}
                          </pre>
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(entry.sql)}
                          aria-label={saved ? 'Remove from saved queries' : 'Save query'}
                          aria-pressed={saved}
                          title={saved ? 'Remove from saved queries' : 'Save query'}
                          data-testid={`history-star-${index}`}
                          className={cn(
                            'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition',
                            saved
                              ? 'border-amber-200 bg-amber-50 text-amber-500'
                              : 'border-line bg-white text-ink-400 hover:border-amber-200 hover:text-amber-500',
                          )}
                        >
                          <Star className={cn('h-4 w-4', saved && 'fill-amber-400')} />
                        </button>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10.5px]">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium',
                              success
                                ? 'border-brand-200 bg-brand-50 text-brand-800'
                                : 'border-red-200 bg-red-50 text-red-700',
                            )}
                          >
                            {success ? (
                              <CheckCircle2 className="h-3 w-3" />
                            ) : (
                              <AlertTriangle className="h-3 w-3" />
                            )}
                            {success ? 'Success' : 'Error'}
                          </span>
                          <span className="inline-flex items-center gap-1 text-ink-400" title={new Date(entry.executedAt).toLocaleString()}>
                            <Clock3 className="h-3 w-3" />
                            {relativeTime(entry.executedAt, openedAt)}
                          </span>
                          <span className="font-mono text-ink-400">{formatDuration(entry.elapsedMs)}</span>
                          {success && (
                            <span className="text-ink-400">
                              {formatNumber(entry.rowCount)} {entry.rowCount === 1 ? 'row' : 'rows'}
                            </span>
                          )}
                        </div>
                        <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-brand-700">
                          Open
                          <ArrowUpRight className="h-3 w-3" />
                        </span>
                      </div>

                      {!success && entry.errorMessage && (
                        <p
                          className="mt-2 truncate rounded-lg bg-red-50 px-2.5 py-1.5 font-mono text-[10.5px] text-red-700"
                          title={entry.errorMessage}
                        >
                          {entry.errorMessage}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )
          ) : favorites.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-16 text-center" data-testid="favorites-empty">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-line bg-white text-ink-300 shadow-sm">
                <Bookmark className="h-5 w-5" />
              </span>
              <p className="mt-3 text-sm font-medium text-ink-700">No saved queries yet</p>
              <p className="mt-1 max-w-[260px] text-xs leading-relaxed text-ink-400">
                Star a query from the editor toolbar or from history to pin it here for later.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5" data-testid="favorites-list">
              {favorites.map((favorite, index) => (
                <li
                  key={favorite.id}
                  className="rounded-2xl border border-line bg-white p-3.5 shadow-card transition hover:border-amber-300"
                >
                  <div className="flex items-start gap-2">
                    <button
                      type="button"
                      onClick={() => onUseQuery(favorite.sql)}
                      data-testid={`favorite-load-${index}`}
                      className="min-w-0 flex-1 text-left"
                      title="Open this saved query in the SQL editor"
                    >
                      <pre className="ql-scroll max-h-[110px] overflow-hidden whitespace-pre-wrap break-words font-mono text-[11.5px] leading-[1.6] text-ink-800">
                        {summarizeSql(favorite.sql, 320)}
                      </pre>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(favorite.sql)}
                      aria-label="Remove from saved queries"
                      title="Remove from saved queries"
                      data-testid={`favorite-remove-${index}`}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-500"
                    >
                      <Star className="h-4 w-4 fill-amber-400" />
                    </button>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between gap-2 text-[10.5px] text-ink-400">
                    <span
                      className="inline-flex items-center gap-1"
                      title={new Date(favorite.savedAt).toLocaleString()}
                    >
                      <Clock3 className="h-3 w-3" />
                      Saved {relativeTime(favorite.savedAt, openedAt)}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-brand-700">
                      Open
                      <ArrowUpRight className="h-3 w-3" />
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border-t border-line bg-white/60 px-5 py-3 text-[10.5px] leading-relaxed text-ink-400">
          History keeps the latest 60 runs; saved queries up to 50. Both live in this browser&apos;s local storage —
          clearing site data removes them.
        </div>
      </aside>
    </div>
  );
}