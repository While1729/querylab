import type {
  LoadResult,
  QueryRunSummary,
  SchemaSnapshot,
} from './types';

export interface InitResult {
  ready: true;
  sqliteVersion: string;
}

export interface RunResult {
  summary: QueryRunSummary;
  schema: SchemaSnapshot;
}

export interface DropResult {
  dropped: boolean;
  schema: SchemaSnapshot;
}

export interface ResetResult {
  reset: true;
  schema: SchemaSnapshot;
}

export type WorkerRequest =
  | { id: number; type: 'init'; wasmUrl: string }
  | { id: number; type: 'loadFile'; fileName: string; buffer: ArrayBuffer }
  | { id: number; type: 'loadSample'; sampleId: string }
  | { id: number; type: 'run'; sql: string }
  | { id: number; type: 'dropObject'; name: string }
  | { id: number; type: 'reset' }
  | { id: number; type: 'getSchema' };

export interface WorkerErrorPayload {
  code: 'QUERY_ERROR' | 'PARSE_ERROR' | 'ENGINE_ERROR' | 'NOT_READY' | 'UNKNOWN';
  message: string;
  line?: number;
  column?: number;
  statementIndex?: number;
  statement?: string;
  rolledBack?: boolean;
}

export type WorkerResponse =
  | { id: number; ok: true; data: InitResult | LoadResult | RunResult | DropResult | ResetResult | SchemaSnapshot }
  | { id: number; ok: false; error: WorkerErrorPayload };