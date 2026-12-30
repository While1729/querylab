import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, RotateCcw, ShieldCheck, UploadCloud } from 'lucide-react';
import { HistoryDrawer } from './components/HistoryDrawer';
import type { LibraryTab } from './components/HistoryDrawer';
import { BrandMark } from './components/icons';
import { Landing } from './components/Landing';
import { Sidebar } from './components/Sidebar';
import { Toasts } from './components/Toasts';
import { TopBar } from './components/TopBar';
import { Workbench } from './components/Workbench';
import { getSampleDataset } from './data/samples';
import type { SampleQuery } from './data/samples';
import { formatNumber } from './lib/format';
import {
  addHistoryEntry,
  isFavoriteSql,
  loadFavorites,
  loadHistory,
  makeHistoryId,
  saveFavorites,
  saveHistory,
  toggleFavoriteSql as toggleFavoriteEntry,
} from './lib/history';
import { getSharedClient, initSharedEngine, toQueryLabError } from './lib/queryClient';
import type { QueryLabClientError } from './lib/queryClient';
import { buildCountQuery, buildPreviewQuery } from './lib/sqlUtils';
import type {
  FavoriteQuery,
  LastRun,
  LoadResult,
  QueryHistoryEntry,
  ResultView,
  SchemaSnapshot,
  TableInfo,
} from './lib/types';
import type { ToastItem, ToastTone } from './lib/ui';

type EngineStatus = 'booting' | 'ready' | 'error';

const EMPTY_SCHEMA: SchemaSnapshot = { tables: [] };
const MAX_FILE_BYTES = 100 * 1024 * 1024;

function EngineBootScreen() {
  return (
    <div className="relative flex h-screen flex-col items-center justify-center overflow-hidden bg-brand-950 px-6 text-center text-white">
      <div className="ql-grid-dark pointer-events-none absolute inset-0 opacity-60" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-96 bg-[radial-gradient(70%_100%_at_50%_0%,rgba(62,164,127,0.28),transparent_70%)]"
      />
      <div className="relative flex flex-col items-center" data-testid="engine-boot-screen">
        <BrandMark className="h-14 w-14 rounded-2xl shadow-[0_20px_50px_-16px_rgba(0,0,0,0.8)]" />
        <h1 className="mt-5 text-2xl font-semibold tracking-[-0.03em]">
          Query<span className="text-brand-300">Lab</span>
        </h1>
        <p className="mt-2 text-sm text-brand-100/60">Starting the local SQL engine…</p>
        <div className="mt-5 h-1 w-52 overflow-hidden rounded-full bg-white/10">
          <div className="ql-shimmer h-full w-full" />
        </div>
        <p className="mt-5 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-brand-200/45">
          <ShieldCheck className="h-3.5 w-3.5" />
          Loading sql.js WebAssembly in your browser
        </p>
      </div>
    </div>
  );
}

function EngineErrorScreen({ message, onRetry }: { message: string | null; onRetry: () => void }) {
  return (
    <div className="ql-paper-grid flex min-h-screen items-center justify-center px-5 py-10">
      <div className="ql-card w-full max-w-lg p-6 sm:p-8" data-testid="engine-error-screen">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-red-200 bg-red-50 text-red-600">
          <AlertTriangle className="h-5 w-5" />
        </span>
        <h1 className="mt-4 text-xl font-semibold tracking-[-0.025em] text-ink-950">
          Couldn&apos;t start the local SQL engine
        </h1>
        <p className="mt-2 text-[13px] leading-relaxed text-ink-500">
          QueryLab runs SQLite locally with WebAssembly. The engine file couldn&apos;t be loaded or initialised in
          this browser tab.
        </p>
        {message && (
          <pre className="ql-scroll mt-4 overflow-x-auto whitespace-pre-wrap rounded-xl border border-red-200/70 bg-red-50/70 px-3.5 py-3 font-mono text-[11.5px] leading-relaxed text-red-800">
            {message}
          </pre>
        )}
        <ul className="mt-4 space-y-1.5 text-[12px] leading-relaxed text-ink-500">
          <li>• Make sure <code className="font-mono text-[11px] text-ink-700">sql-wasm.wasm</code> is served next to this page.</li>
          <li>• If you host QueryLab under a sub-path, rebuild with a matching base URL.</li>
          <li>• A hard refresh usually fixes a stale or partially cached deployment.</li>
        </ul>
        <button
          type="button"
          onClick={onRetry}
          data-testid="retry-engine-btn"
          className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-brand-900 px-4 text-sm font-semibold text-white shadow-glow transition hover:bg-brand-800"
        >
          <RotateCcw className="h-4 w-4" />
          Retry engine startup
        </button>
      </div>
    </div>
  );
}

export default function App() {
  // --- Engine lifecycle ---------------------------------------------------
  const [engineStatus, setEngineStatus] = useState<EngineStatus>('booting');
  const [engineError, setEngineError] = useState<string | null>(null);
  const [bootAttempt, setBootAttempt] = useState(0);
  const engineReady = engineStatus === 'ready';
  const engineReadyRef = useRef(false);

  // --- Workspace state ----------------------------------------------------
  const [schema, setSchema] = useState<SchemaSnapshot>(EMPTY_SCHEMA);
  const [activeSampleId, setActiveSampleId] = useState<string | null>(null);
  const [sourceLabel, setSourceLabel] = useState('');
  const [sql, setSql] = useState('');
  const [lastRun, setLastRun] = useState<LastRun | null>(null);
  const [resultView, setResultView] = useState<ResultView>('table');
  const [error, setError] = useState<QueryLabClientError | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [busy, setBusy] = useState(false);

  // --- Local library + UI chrome -----------------------------------------
  const [history, setHistory] = useState<QueryHistoryEntry[]>(() => loadHistory());
  const [favorites, setFavorites] = useState<FavoriteQuery[]>(() => loadFavorites());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<LibraryTab>('history');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Refs mirror state for async handlers, CodeMirror keymaps and drag listeners.
  const schemaRef = useRef<SchemaSnapshot>(schema);
  const sqlRef = useRef(sql);
  const activeSampleIdRef = useRef<string | null>(activeSampleId);
  const busyRef = useRef(false);
  const isRunningRef = useRef(false);
  const historyRef = useRef<QueryHistoryEntry[]>(history);
  const favoritesRef = useRef<FavoriteQuery[]>(favorites);
  schemaRef.current = schema;
  sqlRef.current = sql;
  activeSampleIdRef.current = activeSampleId;
  historyRef.current = history;
  favoritesRef.current = favorites;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const toastIdRef = useRef(1);
  const toastTimersRef = useRef<Map<number, number>>(new Map());

  // --- Toasts -------------------------------------------------------------
  const dismissToast = useCallback((id: number) => {
    const timer = toastTimersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((previous) => previous.filter((toast) => toast.id !== id));
  }, []);

  const pushToast = useCallback((message: string, tone: ToastTone = 'info') => {
    const id = toastIdRef.current;
    toastIdRef.current += 1;
    setToasts((previous) => [...previous, { id, message, tone }].slice(-3));
    const timer = window.setTimeout(
      () => {
        toastTimersRef.current.delete(id);
        setToasts((previous) => previous.filter((toast) => toast.id !== id));
      },
      tone === 'error' ? 6500 : 4200,
    );
    toastTimersRef.current.set(id, timer);
  }, []);

  useEffect(
    () => () => {
      toastTimersRef.current.forEach((timer) => window.clearTimeout(timer));
      toastTimersRef.current.clear();
    },
    [],
  );

  // --- Boot the shared SQL worker once (StrictMode-safe) ------------------
  useEffect(() => {
    let cancelled = false;
    engineReadyRef.current = false;
    setEngineStatus('booting');
    setEngineError(null);

    const boot = async () => {
      try {
        await initSharedEngine();
        const snapshot = await getSharedClient().getSchema();
        if (cancelled) return;
        engineReadyRef.current = true;
        setSchema(snapshot);
        setEngineStatus('ready');
      } catch (caught) {
        if (cancelled) return;
        engineReadyRef.current = false;
        setEngineStatus('error');
        setEngineError(toQueryLabError(caught).message);
      }
    };
    void boot();

    return () => {
      cancelled = true;
    };
  }, [bootAttempt]);

  // --- History + favorites persistence ------------------------------------
  const pushHistory = useCallback((entry: QueryHistoryEntry) => {
    const next = addHistoryEntry(historyRef.current, entry);
    historyRef.current = next;
    setHistory(next);
    saveHistory(next);
  }, []);

  const toggleFavoriteBySql = useCallback(
    (sqlText: string) => {
      const trimmed = sqlText.trim();
      if (!trimmed) return;
      const wasSaved = isFavoriteSql(favoritesRef.current, sqlText);
      const next = toggleFavoriteEntry(favoritesRef.current, sqlText);
      favoritesRef.current = next;
      setFavorites(next);
      saveFavorites(next);
      pushToast(
        wasSaved ? 'Removed from saved queries.' : 'Saved query to your local library.',
        wasSaved ? 'info' : 'success',
      );
    },
    [pushToast],
  );

  const handleToggleFavoriteCurrent = useCallback(() => {
    toggleFavoriteBySql(sqlRef.current);
  }, [toggleFavoriteBySql]);

  const handleClearHistory = useCallback(() => {
    historyRef.current = [];
    setHistory([]);
    saveHistory([]);
    pushToast('Query history cleared.', 'info');
  }, [pushToast]);

  // --- SQL execution ------------------------------------------------------
  const runSqlInternal = useCallback(
    async (sqlToRun: string) => {
      const trimmed = sqlToRun.trim();
      if (!trimmed) return;
      if (isRunningRef.current) return;
      if (!engineReadyRef.current) {
        pushToast('The local SQL engine is still starting. Try again in a moment.', 'info');
        return;
      }
      isRunningRef.current = true;
      setIsRunning(true);
      setError(null);
      const attemptStartedAt = Date.now();
      try {
        const runResult = await getSharedClient().run(sqlToRun);
        const executedAt = Date.now();
        setLastRun({ summary: runResult.summary, sql: sqlToRun, executedAt });
        setSchema(runResult.schema);
        const rowCount = runResult.summary.results.reduce(
          (sum, item) => sum + (item.kind === 'rows' ? item.rows.length : 0),
          0,
        );
        pushHistory({
          id: makeHistoryId(sqlToRun, executedAt),
          sql: sqlToRun,
          executedAt,
          elapsedMs: runResult.summary.elapsedMs,
          rowCount,
          status: 'success',
        });
      } catch (caught) {
        const queryError = toQueryLabError(caught);
        setError(queryError);
        const executedAt = Date.now();
        pushHistory({
          id: makeHistoryId(sqlToRun, executedAt),
          sql: sqlToRun,
          executedAt,
          elapsedMs: Math.max(0, executedAt - attemptStartedAt),
          rowCount: 0,
          status: 'error',
          errorMessage:
            typeof queryError.line === 'number'
              ? `Line ${queryError.line}: ${queryError.message}`
              : queryError.message,
        });
      } finally {
        isRunningRef.current = false;
        setIsRunning(false);
      }
    },
    [pushHistory, pushToast],
  );

  const handleRun = useCallback(() => {
    if (busyRef.current || isRunningRef.current) return;
    void runSqlInternal(sqlRef.current);
  }, [runSqlInternal]);

  const handleSqlChange = useCallback((value: string) => {
    sqlRef.current = value;
    setSql(value);
    setError((previous) => (previous ? null : previous));
  }, []);

  const handlePresetSelect = useCallback(
    (preset: SampleQuery) => {
      if (busyRef.current || isRunningRef.current) return;
      sqlRef.current = preset.sql;
      setSql(preset.sql);
      setError(null);
      void runSqlInternal(preset.sql);
    },
    [runSqlInternal],
  );

  // --- Loading data -------------------------------------------------------
  const applyLoadResult = useCallback(
    (loadResult: LoadResult, sampleId: string | null, labelOverride?: string) => {
      setSchema(loadResult.schema);
      setActiveSampleId(sampleId);
      activeSampleIdRef.current = sampleId;
      setSourceLabel(labelOverride ?? loadResult.sourceLabel);
      sqlRef.current = loadResult.defaultQuery;
      setSql(loadResult.defaultQuery);
      setError(null);
      setResultView('table');
    },
    [],
  );

  const handleLoadSample = useCallback(
    async (sampleId: string) => {
      const dataset = getSampleDataset(sampleId);
      if (!dataset) return;
      if (!engineReadyRef.current) {
        pushToast('The local SQL engine is still starting. Try again in a moment.', 'info');
        return;
      }
      if (busyRef.current || isRunningRef.current) return;

      busyRef.current = true;
      setBusy(true);
      setSidebarOpen(false);
      try {
        const client = getSharedClient();
        if (schemaRef.current.tables.length > 0) {
          await client.reset();
          setLastRun(null);
        }
        const loadResult = await client.loadSample(sampleId);
        applyLoadResult(loadResult, sampleId);
        setDrawerOpen(false);
        const totalRows = loadResult.loaded.reduce((sum, table) => sum + table.rowCount, 0);
        pushToast(`Loaded ${dataset.title} · ${formatNumber(totalRows)} rows locally.`, 'success');
        await runSqlInternal(loadResult.defaultQuery);
      } catch (caught) {
        pushToast(`Could not load ${dataset.title}: ${toQueryLabError(caught).message}`, 'error');
        try {
          const snapshot = await getSharedClient().getSchema();
          setSchema(snapshot);
          if (snapshot.tables.length === 0) {
            setActiveSampleId(null);
            activeSampleIdRef.current = null;
            setLastRun(null);
            sqlRef.current = '';
            setSql('');
          }
        } catch {
          // Engine itself failed; the boot error screen handles full restarts.
        }
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [applyLoadResult, pushToast, runSqlInternal],
  );

  const handleFiles = useCallback(
    async (incoming: File[]) => {
      if (incoming.length === 0) return;
      if (!engineReadyRef.current) {
        pushToast('The local SQL engine is still starting. Try again in a moment.', 'info');
        return;
      }
      if (busyRef.current || isRunningRef.current) {
        pushToast('Hold on — a query or import is still running.', 'info');
        return;
      }

      busyRef.current = true;
      setBusy(true);
      setSidebarOpen(false);

      const loadedNames: string[] = [];
      const failures: string[] = [];
      const warnings: string[] = [];
      let lastResult: LoadResult | null = null;
      let resetForUploads = false;

      try {
        const client = getSharedClient();
        for (const file of incoming) {
          if (file.size === 0) {
            failures.push(`${file.name}: empty`);
            pushToast(`${file.name} is empty.`, 'error');
            continue;
          }
          if (file.size > MAX_FILE_BYTES) {
            failures.push(`${file.name}: too large`);
            pushToast(
              `${file.name} is ${(file.size / (1024 * 1024)).toFixed(1)} MB. The limit is 100 MB per file.`,
              'error',
            );
            continue;
          }
          try {
            if (!resetForUploads && activeSampleIdRef.current !== null) {
              // Starting from a sample: let the user's own files own a clean workspace.
              await client.reset();
              activeSampleIdRef.current = null;
              setActiveSampleId(null);
              setSourceLabel('');
              setLastRun(null);
              setSchema(EMPTY_SCHEMA);
              resetForUploads = true;
            }
            const buffer = await file.arrayBuffer();
            const loadResult = await client.loadFile(file.name, buffer);
            lastResult = loadResult;
            loadedNames.push(file.name);
            warnings.push(...loadResult.warnings);
          } catch (caught) {
            failures.push(`${file.name}: ${toQueryLabError(caught).message}`);
            pushToast(`Couldn't load ${file.name}: ${toQueryLabError(caught).message}`, 'error');
          }
        }

        if (lastResult && loadedNames.length > 0) {
          const label =
            loadedNames.length === 1
              ? lastResult.sourceLabel
              : `${lastResult.sourceLabel} +${loadedNames.length - 1} more`;
          applyLoadResult(lastResult, null, label);
          const notices = warnings.slice(0, 3);
          for (const notice of notices) pushToast(notice, 'info');
          if (warnings.length > notices.length) {
            pushToast(`${warnings.length - notices.length} more import notice(s) were reported.`, 'info');
          }
          pushToast(
            loadedNames.length === 1
              ? `Loaded ${loadedNames[0]} locally.`
              : `Loaded ${loadedNames.length} files locally.`,
            'success',
          );
          if (failures.length > 0) {
            pushToast(`${failures.length} file(s) could not be loaded.`, 'error');
          }
          if (lastResult.defaultQuery) {
            await runSqlInternal(lastResult.defaultQuery);
          }
        }
      } catch (caught) {
        pushToast(toQueryLabError(caught).message, 'error');
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [applyLoadResult, pushToast, runSqlInternal],
  );

  const handleBrowse = useCallback(() => {
    if (!engineReadyRef.current) {
      pushToast('The local SQL engine is still starting. Try again in a moment.', 'info');
      return;
    }
    if (busyRef.current || isRunningRef.current) return;
    fileInputRef.current?.click();
  }, [pushToast]);

  // --- Schema Explorer actions -------------------------------------------
  const handlePreviewTable = useCallback(
    (table: TableInfo) => {
      if (busyRef.current || isRunningRef.current) return;
      const previewSql = buildPreviewQuery(table.name, 100);
      sqlRef.current = previewSql;
      setSql(previewSql);
      setError(null);
      setResultView('table');
      setSidebarOpen(false);
      void runSqlInternal(previewSql);
    },
    [runSqlInternal],
  );

  const handleCountTable = useCallback(
    (table: TableInfo) => {
      if (busyRef.current || isRunningRef.current) return;
      const countSql = buildCountQuery(table.name);
      sqlRef.current = countSql;
      setSql(countSql);
      setError(null);
      setResultView('table');
      setSidebarOpen(false);
      void runSqlInternal(countSql);
    },
    [runSqlInternal],
  );

  const handleDropTable = useCallback(
    async (name: string) => {
      if (busyRef.current || isRunningRef.current) return;
      const confirmed = window.confirm(
        `Drop "${name}" from this session?\n\nThis only removes it from the in-memory database. Your original file on disk is untouched.`,
      );
      if (!confirmed) return;

      busyRef.current = true;
      setBusy(true);
      try {
        const dropResult = await getSharedClient().dropObject(name);
        schemaRef.current = dropResult.schema;
        setSchema(dropResult.schema);
        if (dropResult.schema.tables.length === 0) {
          activeSampleIdRef.current = null;
          setActiveSampleId(null);
          setSourceLabel('');
          sqlRef.current = '';
          setSql('');
          setLastRun(null);
          setError(null);
          setResultView('table');
          setSidebarOpen(false);
        }
        pushToast(
          dropResult.dropped ? `Dropped ${name} from this session.` : `Table ${name} was not found.`,
          'info',
        );
      } catch (caught) {
        pushToast(toQueryLabError(caught).message, 'error');
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [pushToast],
  );

  const handleReset = useCallback(async () => {
    if (busyRef.current || isRunningRef.current) return;
    if (schemaRef.current.tables.length > 0) {
      const confirmed = window.confirm(
        'Start a new session?\n\nThis clears the loaded tables from memory. Your files on disk are not modified.',
      );
      if (!confirmed) return;
    }
    busyRef.current = true;
    setBusy(true);
    setSidebarOpen(false);
    try {
      const resetResult = await getSharedClient().reset();
      schemaRef.current = resetResult.schema;
      setSchema(resetResult.schema);
      setActiveSampleId(null);
      activeSampleIdRef.current = null;
      setSourceLabel('');
      sqlRef.current = '';
      setSql('');
      setLastRun(null);
      setError(null);
      setResultView('table');
      setDrawerOpen(false);
      pushToast('Session cleared. Ready for a fresh dataset.', 'info');
    } catch (caught) {
      pushToast(toQueryLabError(caught).message, 'error');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [pushToast]);

  // --- History drawer actions --------------------------------------------
  const handleUseQuery = useCallback(
    (querySql: string) => {
      if (busyRef.current || isRunningRef.current) return;
      sqlRef.current = querySql;
      setSql(querySql);
      setError(null);
      setDrawerOpen(false);
      pushToast('Query loaded into the editor. Press Ctrl+Enter to run.', 'info');
    },
    [pushToast],
  );

  const handleOpenHistory = useCallback(() => {
    setDrawerTab('history');
    setDrawerOpen(true);
  }, []);

  // --- Global drag & drop -------------------------------------------------
  useEffect(() => {
    if (!engineReady) return undefined;
    let depth = 0;

    const isFileDrag = (event: DragEvent) => {
      const types = event.dataTransfer?.types;
      return Boolean(types && Array.from(types).includes('Files'));
    };
    const onDragEnter = (event: DragEvent) => {
      if (!isFileDrag(event)) return;
      event.preventDefault();
      depth += 1;
      setDragging(true);
    };
    const onDragOver = (event: DragEvent) => {
      if (!isFileDrag(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    };
    const onDragLeave = (event: DragEvent) => {
      if (!isFileDrag(event)) return;
      event.preventDefault();
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const onDrop = (event: DragEvent) => {
      if (!event.dataTransfer) return;
      event.preventDefault();
      depth = 0;
      setDragging(false);
      const files = Array.from(event.dataTransfer.files ?? []);
      if (files.length > 0) void handleFiles(files);
    };
    const onDragEnd = () => {
      depth = 0;
      setDragging(false);
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    window.addEventListener('dragend', onDragEnd);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
      window.removeEventListener('dragend', onDragEnd);
    };
  }, [engineReady, handleFiles]);

  // --- Early boot states --------------------------------------------------
  if (engineStatus === 'booting') {
    return <EngineBootScreen />;
  }
  if (engineStatus === 'error') {
    return (
      <EngineErrorScreen
        message={engineError}
        onRetry={() => setBootAttempt((attempt) => attempt + 1)}
      />
    );
  }

  const hasWorkspace = schema.tables.length > 0;
  const interactionsBusy = busy || isRunning;

  return (
    <div className="flex h-screen overflow-hidden bg-paper text-ink-900">
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close sidebar"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-ink-950/40 backdrop-blur-[2px] lg:hidden"
        />
      )}

      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        schema={schema}
        activeSampleId={activeSampleId}
        engineReady={engineReady}
        busy={interactionsBusy}
        onBrowse={handleBrowse}
        onLoadSample={(sampleId) => void handleLoadSample(sampleId)}
        onPreviewTable={handlePreviewTable}
        onCountTable={handleCountTable}
        onDropTable={(name) => void handleDropTable(name)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          hasWorkspace={hasWorkspace}
          sourceLabel={sourceLabel || 'Session'}
          tableCount={schema.tables.length}
          historyCount={history.length}
          onMenuClick={() => setSidebarOpen(true)}
          onOpenHistory={handleOpenHistory}
          onReset={() => void handleReset()}
        />

        <main className="ql-scroll relative min-h-0 flex-1 overflow-y-auto">
          {hasWorkspace ? (
            <Workbench
              schema={schema}
              activeSampleId={activeSampleId}
              sql={sql}
              isRunning={isRunning}
              error={error}
              lastRun={lastRun}
              resultView={resultView}
              favorites={favorites}
              onSqlChange={handleSqlChange}
              onRun={handleRun}
              onPresetSelect={handlePresetSelect}
              onToggleFavorite={handleToggleFavoriteCurrent}
              onResultViewChange={setResultView}
              onNotify={pushToast}
            />
          ) : (
            <Landing
              engineReady={engineReady}
              busy={interactionsBusy}
              onBrowse={handleBrowse}
              onLoadSample={(sampleId) => void handleLoadSample(sampleId)}
            />
          )}
        </main>
      </div>

      <HistoryDrawer
        open={drawerOpen}
        tab={drawerTab}
        history={history}
        favorites={favorites}
        onTabChange={setDrawerTab}
        onClose={() => setDrawerOpen(false)}
        onUseQuery={handleUseQuery}
        onToggleFavorite={toggleFavoriteBySql}
        onClearHistory={handleClearHistory}
      />

      <Toasts toasts={toasts} onDismiss={dismissToast} />

      {dragging && (
        <div
          className="pointer-events-none fixed inset-0 z-[80] flex items-center justify-center bg-brand-950/80 p-6 backdrop-blur-sm"
          data-testid="drop-overlay"
        >
          <div className="flex max-w-md flex-col items-center rounded-[28px] border-2 border-dashed border-brand-300/70 bg-brand-900/85 px-8 py-11 text-center text-white shadow-2xl sm:px-12">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-300/15 text-brand-200">
              <UploadCloud className="h-7 w-7" />
            </span>
            <p className="mt-4 text-xl font-semibold tracking-[-0.02em]">Drop files to load locally</p>
            <p className="mt-1.5 text-sm leading-relaxed text-brand-100/70">
              CSV, TSV, JSON, NDJSON, SQLite — up to 100 MB each. Nothing leaves this browser.
            </p>
          </div>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".csv,.tsv,.tab,.json,.ndjson,.jsonl,.sqlite,.sqlite3,.db"
        className="hidden"
        data-testid="file-input"
        onChange={(event) => {
          const input = event.currentTarget;
          const files = Array.from(input.files ?? []);
          input.value = '';
          if (files.length > 0) void handleFiles(files);
        }}
      />
    </div>
  );
}