import type { LoadResult, SchemaSnapshot } from './types';
import type {
  DropResult,
  InitResult,
  ResetResult,
  RunResult,
  WorkerErrorPayload,
  WorkerRequest,
  WorkerResponse,
} from './workerProtocol';

type WorkerRequestPayload = WorkerRequest extends infer Request
  ? Request extends { id: number }
    ? Omit<Request, 'id'>
    : never
  : never;

interface PendingCall {
  resolve: (data: unknown) => void;
  reject: (error: QueryLabClientError) => void;
}

export class QueryLabClientError extends Error {
  readonly code: WorkerErrorPayload['code'];
  readonly line?: number;
  readonly column?: number;
  readonly statementIndex?: number;
  readonly statement?: string;
  readonly rolledBack?: boolean;

  constructor(payload: WorkerErrorPayload) {
    super(payload.message);
    this.name = 'QueryLabClientError';
    this.code = payload.code;
    this.line = payload.line;
    this.column = payload.column;
    this.statementIndex = payload.statementIndex;
    this.statement = payload.statement;
    this.rolledBack = payload.rolledBack;
  }

  get payload(): WorkerErrorPayload {
    return {
      code: this.code,
      message: this.message,
      line: this.line,
      column: this.column,
      statementIndex: this.statementIndex,
      statement: this.statement,
      rolledBack: this.rolledBack,
    };
  }
}

export function toQueryLabError(error: unknown): QueryLabClientError {
  if (error instanceof QueryLabClientError) return error;
  if (error instanceof Error) return new QueryLabClientError({ code: 'UNKNOWN', message: error.message });
  return new QueryLabClientError({ code: 'UNKNOWN', message: String(error) });
}

/**
 * Promise-based RPC client for the SQL Web Worker. A single worker owns the
 * in-memory sql.js database; the main thread only exchanges plain messages.
 */
export class QueryLabClient {
  private readonly worker: Worker;
  private nextId = 1;
  private readonly pending = new Map<number, PendingCall>();
  private fatalError: QueryLabClientError | null = null;

  constructor() {
    this.worker = new Worker(new URL('../worker/db.worker.ts', import.meta.url), {
      type: 'module',
      name: 'querylab-db',
    });

    this.worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const response = event.data;
      const call = this.pending.get(response.id);
      if (!call) return;
      this.pending.delete(response.id);
      if (response.ok) {
        call.resolve(response.data);
      } else {
        call.reject(new QueryLabClientError(response.error));
      }
    };

    this.worker.onerror = (event: ErrorEvent) => {
      event.preventDefault?.();
      const payload: WorkerErrorPayload = {
        code: 'ENGINE_ERROR',
        message: event.message
          ? `The local SQL worker stopped unexpectedly: ${event.message}`
          : 'The local SQL worker stopped unexpectedly.',
      };
      this.failAll(new QueryLabClientError(payload));
    };
  }

  private failAll(error: QueryLabClientError): void {
    this.fatalError = error;
    for (const call of this.pending.values()) call.reject(error);
    this.pending.clear();
  }

  private call<T>(request: WorkerRequestPayload, transfer: Transferable[] = []): Promise<T> {
    if (this.fatalError) return Promise.reject(this.fatalError);
    const id = this.nextId;
    this.nextId += 1;

    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, {
        resolve: resolve as (data: unknown) => void,
        reject,
      });
      try {
        this.worker.postMessage({ ...request, id } as WorkerRequest, transfer);
      } catch (error) {
        this.pending.delete(id);
        reject(
          new QueryLabClientError({
            code: 'ENGINE_ERROR',
            message: error instanceof Error ? error.message : 'Could not send a request to the SQL worker.',
          }),
        );
      }
    });
  }

  init(wasmUrl: string): Promise<InitResult> {
    return this.call<InitResult>({ type: 'init', wasmUrl });
  }

  loadFile(fileName: string, buffer: ArrayBuffer): Promise<LoadResult> {
    return this.call<LoadResult>({ type: 'loadFile', fileName, buffer }, [buffer]);
  }

  loadSample(sampleId: string): Promise<LoadResult> {
    return this.call<LoadResult>({ type: 'loadSample', sampleId });
  }

  run(sql: string): Promise<RunResult> {
    return this.call<RunResult>({ type: 'run', sql });
  }

  dropObject(name: string): Promise<DropResult> {
    return this.call<DropResult>({ type: 'dropObject', name });
  }

  reset(): Promise<ResetResult> {
    return this.call<ResetResult>({ type: 'reset' });
  }

  getSchema(): Promise<SchemaSnapshot> {
    return this.call<SchemaSnapshot>({ type: 'getSchema' });
  }

  terminate(): void {
    this.worker.terminate();
    this.failAll(
      new QueryLabClientError({
        code: 'ENGINE_ERROR',
        message: 'The local SQL worker was terminated.',
      }),
    );
  }
}

export function resolveWasmUrl(): string {
  return new URL('sql-wasm.wasm', document.baseURI).href;
}

let sharedClient: QueryLabClient | null = null;
let sharedReady: Promise<InitResult> | null = null;

export function getSharedClient(): QueryLabClient {
  if (!sharedClient) sharedClient = new QueryLabClient();
  return sharedClient;
}

/**
 * Boots the shared SQL worker once. Calling it again returns the same promise,
 * which keeps React StrictMode double-effects from spawning two workers.
 */
export function initSharedEngine(forceNew = false): Promise<InitResult> {
  if (forceNew) {
    sharedClient?.terminate();
    sharedClient = null;
    sharedReady = null;
  }
  if (!sharedReady) {
    const client = getSharedClient();
    sharedReady = client.init(resolveWasmUrl()).catch((error: unknown) => {
      sharedReady = null;
      client.terminate();
      sharedClient = null;
      throw toQueryLabError(error);
    });
  }
  return sharedReady;
}