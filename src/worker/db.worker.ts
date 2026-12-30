/// <reference lib="webworker" />
import initSqlJs from 'sql.js';
import { getSampleDataset } from '../data/samples';
import { DataParseError, QueryExecutionError } from '../lib/errors';
import { parseCsv, parseCsvFile } from '../lib/parseCsv';
import { parseJson, tableFromRecords } from '../lib/parseJson';
import { SqlEngine } from '../lib/sqlEngine';
import { quoteIdent } from '../lib/sqlUtils';
import type { LoadResult, ParsedTable, SchemaSnapshot } from '../lib/types';
import type {
  DropResult,
  InitResult,
  ResetResult,
  RunResult,
  WorkerErrorPayload,
  WorkerRequest,
  WorkerResponse,
} from '../lib/workerProtocol';

interface WorkerScope {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage(message: WorkerResponse): void;
}

const scope = self as unknown as WorkerScope;

let engine: SqlEngine | null = null;

function parseError(error: unknown): WorkerErrorPayload {
  if (error instanceof QueryExecutionError) return error.toDetails();
  if (error instanceof DataParseError) return { code: 'PARSE_ERROR', message: error.message };
  if (error instanceof Error) return { code: 'ENGINE_ERROR', message: error.message };
  return { code: 'UNKNOWN', message: String(error) };
}

function decodeTextBytes(bytes: Uint8Array): string {
  if (bytes.length >= 2) {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) {
      return new TextDecoder('utf-16le').decode(bytes.subarray(2));
    }
    if (bytes[0] === 0xfe && bytes[1] === 0xff) {
      return new TextDecoder('utf-16be').decode(bytes.subarray(2));
    }
  }
  return new TextDecoder('utf-8').decode(bytes);
}

function hasSqliteHeader(bytes: Uint8Array): boolean {
  const header = 'SQLite format 3\0';
  if (bytes.length < header.length) return false;
  for (let i = 0; i < header.length; i += 1) {
    if (bytes[i] !== header.charCodeAt(i)) return false;
  }
  return true;
}

function defaultQueryForSchema(schema: SchemaSnapshot): string {
  const first = schema.tables[0];
  if (!first) return 'SELECT 1 AS ready;';
  return `SELECT *\nFROM ${quoteIdent(first.name)}\nLIMIT 100;`;
}

function loadFile(fileName: string, buffer: ArrayBuffer): LoadResult {
  if (!engine) throw new Error('The local SQL engine is still starting. Try again in a moment.');
  const bytes = new Uint8Array(buffer);
  if (bytes.length === 0) {
    throw new DataParseError(`"${fileName}" is empty.`);
  }

  const lower = fileName.toLowerCase();
  const extension = /\.[^.]+$/.exec(lower)?.[0] ?? '';
  const looksLikeSqlite = hasSqliteHeader(bytes);
  const sqliteExtension = ['.sqlite', '.sqlite3', '.db'].includes(extension);

  if (looksLikeSqlite || sqliteExtension) {
    const imported = engine.importSqlite(bytes, fileName);
    const schema = engine.getSchema();
    const tableNames = new Set(schema.tables.filter((table) => table.kind === 'table').map((table) => table.name));
    const firstTable = imported.loaded.find((item) => item.kind === 'table' && tableNames.has(item.name));
    return {
      loaded: imported.loaded,
      replaced: imported.replaced,
      schema,
      warnings: imported.warnings,
      defaultQuery: firstTable ? defaultQueryForSchema({ tables: [schema.tables.find((t) => t.name === firstTable.name)!] }) : defaultQueryForSchema(schema),
      sourceLabel: fileName,
    };
  }

  let parsedTables: ParsedTable[] = [];
  const warnings: string[] = [];

  if (extension === '.csv' || extension === '.tsv' || extension === '.tab') {
    const text = decodeTextBytes(bytes);
    const parsed = parseCsvFile(text, fileName);
    parsedTables = [parsed.table];
    warnings.push(...parsed.warnings);
  } else if (extension === '.json' || extension === '.ndjson' || extension === '.jsonl') {
    const text = decodeTextBytes(bytes);
    const parsed = parseJson(text, fileName);
    parsedTables = parsed.tables;
    warnings.push(...parsed.warnings);
  } else if (!extension) {
    // No extension: make a best-effort guess from the contents.
    const text = decodeTextBytes(bytes);
    const trimmed = text.trimStart();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      const parsed = parseJson(text, fileName);
      parsedTables = parsed.tables;
      warnings.push(...parsed.warnings);
    } else {
      const parsed = parseCsv(text, { tableName: fileName });
      parsedTables = [parsed.table];
      warnings.push(...parsed.warnings);
    }
  } else {
    throw new DataParseError(
      `Unsupported file type "${extension}". QueryLab opens .csv, .tsv, .json, .sqlite, and .db files.`,
    );
  }

  const loadResult = engine.loadTables(parsedTables);
  const schema = engine.getSchema();
  return {
    loaded: loadResult.loaded,
    replaced: loadResult.replaced,
    schema,
    warnings,
    defaultQuery: schema.tables[0] ? defaultQueryForSchema({ tables: [schema.tables[0]] }) : defaultQueryForSchema(schema),
    sourceLabel: fileName,
  };
}

function loadSample(sampleId: string): LoadResult {
  if (!engine) throw new Error('The local SQL engine is still starting. Try again in a moment.');
  const dataset = getSampleDataset(sampleId);
  if (!dataset) {
    throw new DataParseError(`Unknown sample dataset "${sampleId}".`);
  }
  const tables = dataset.tables.map((table) => tableFromRecords(table.name, table.rows));
  const loadResult = engine.loadTables(tables);
  const schema = engine.getSchema();
  return {
    loaded: loadResult.loaded,
    replaced: loadResult.replaced,
    schema,
    warnings: [],
    defaultQuery: dataset.queries[0]?.sql ?? defaultQueryForSchema(schema),
    sourceLabel: dataset.title,
  };
}

async function handleRequest(request: WorkerRequest): Promise<unknown> {
  switch (request.type) {
    case 'init': {
      const SQL = await initSqlJs({ locateFile: () => request.wasmUrl });
      engine = new SqlEngine(SQL);
      const versionResult = engine.run('SELECT sqlite_version() AS version;');
      const sqliteVersion = String(versionResult.results[0]?.rows[0]?.[0] ?? 'unknown');
      const result: InitResult = { ready: true, sqliteVersion };
      return result;
    }
    case 'loadFile':
      return loadFile(request.fileName, request.buffer);
    case 'loadSample':
      return loadSample(request.sampleId);
    case 'run': {
      if (!engine) throw new Error('The local SQL engine is not ready yet.');
      const summary = engine.run(request.sql);
      const schema = engine.getSchema();
      const result: RunResult = { summary, schema };
      return result;
    }
    case 'dropObject': {
      if (!engine) throw new Error('The local SQL engine is not ready yet.');
      const dropped = engine.dropObject(request.name);
      const schema = engine.getSchema();
      const result: DropResult = { dropped, schema };
      return result;
    }
    case 'reset': {
      if (!engine) throw new Error('The local SQL engine is not ready yet.');
      engine.reset();
      const schema = engine.getSchema();
      const result: ResetResult = { reset: true, schema };
      return result;
    }
    case 'getSchema': {
      if (!engine) throw new Error('The local SQL engine is not ready yet.');
      return engine.getSchema();
    }
    default:
      throw new Error('Unknown worker request.');
  }
}

scope.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  try {
    const data = await handleRequest(request);
    scope.postMessage({ id: request.id, ok: true, data } as WorkerResponse);
  } catch (error) {
    scope.postMessage({ id: request.id, ok: false, error: parseError(error) });
  }
};