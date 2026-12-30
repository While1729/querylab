import { createRequire } from 'node:module';
import initSqlJs from 'sql.js';
import { SqlEngine } from '../lib/sqlEngine';

const require = createRequire(import.meta.url);
let sqlPromise: ReturnType<typeof initSqlJs> | null = null;

/** Boots a fresh in-memory SqlEngine backed by Node's sql.js WASM build. */
export async function createTestEngine(): Promise<SqlEngine> {
  if (!sqlPromise) {
    const wasmPath = require.resolve('sql.js/dist/sql-wasm.wasm');
    sqlPromise = initSqlJs({ locateFile: () => wasmPath });
  }
  const SQL = await sqlPromise;
  return new SqlEngine(SQL);
}