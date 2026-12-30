import { describe, expect, it } from 'vitest';
import { getSampleDataset, getSampleDatasets, SAMPLE_IDS } from '../../data/samples';
import { tableFromRecords } from '../parseJson';
import type { SqlEngine } from '../sqlEngine';
import { createTestEngine } from '../../test/sqlTestHelper';

describe('sample datasets', () => {
  it('ships three deterministic datasets with expected table shapes', () => {
    const datasets = getSampleDatasets();
    expect(datasets.map((dataset) => dataset.id)).toEqual([...SAMPLE_IDS]);
    expect(getSampleDatasets()).toBe(datasets);

    const orders = getSampleDataset('ecommerce')!;
    expect(orders.tables.map((table) => [table.name, table.rows.length])).toEqual([
      ['orders', 240],
      ['products', 12],
    ]);
    expect(orders.totalRows).toBe(252);
    expect(orders.queries).toHaveLength(4);
    const firstOrder = orders.tables[0].rows[0];
    expect(firstOrder).toMatchObject({ order_id: 10001 });
    expect(String(firstOrder.order_date)).toMatch(/^2025-01-\d{2}$/);
    expect(Number(firstOrder.product_id)).toBeGreaterThanOrEqual(101);
    expect(Number(firstOrder.product_id)).toBeLessThanOrEqual(112);
    expect(orders.tables[0].rows[239].order_id).toBe(10240);

    const github = getSampleDataset('github')!;
    expect(github.tables.map((table) => [table.name, table.rows.length])).toEqual([
      ['repos', 24],
      ['weekly_activity', 288],
    ]);
    expect(github.totalRows).toBe(312);

    const scores = getSampleDataset('scores')!;
    expect(scores.tables.map((table) => [table.name, table.rows.length])).toEqual([
      ['students', 48],
      ['scores', 240],
    ]);
    expect(scores.totalRows).toBe(288);

    expect(getSampleDataset('missing')).toBeUndefined();
  });

  it('every preset query runs successfully against its own dataset', async () => {
    const engines: SqlEngine[] = [];
    try {
      for (const dataset of getSampleDatasets()) {
        const engine = await createTestEngine();
        engines.push(engine);
        const tables = dataset.tables.map((table) => tableFromRecords(table.name, table.rows));
        engine.loadTables(tables);

        const schema = engine.getSchema();
        expect(schema.tables.map((table) => table.name)).toEqual(dataset.tables.map((table) => table.name));

        for (const query of dataset.queries) {
          const summary = engine.run(query.sql);
          expect(summary.statementCount, `${dataset.id}/${query.id} statement count`).toBe(1);
          const result = summary.results[0];
          expect(result.kind, `${dataset.id}/${query.id} kind`).toBe('rows');
          expect(result.rowCount, `${dataset.id}/${query.id} row count`).toBeGreaterThan(0);
          expect(result.columns.length, `${dataset.id}/${query.id} columns`).toBeGreaterThan(1);
          expect(result.rows.every((row) => row.length === result.columns.length)).toBe(true);
        }
      }
    } finally {
      engines.forEach((engine) => engine.reset());
    }
  });

  it('produces richer, expected shapes for key sample queries', async () => {
    const engine = await createTestEngine();
    try {
      const orders = getSampleDataset('ecommerce')!;
      engine.loadTables(orders.tables.map((table) => tableFromRecords(table.name, table.rows)));
      const monthly = engine.run(orders.queries[0].sql).results[0];
      expect(monthly.columns).toEqual(['month', 'revenue', 'orders']);
      expect(monthly.rowCount).toBe(12);
      expect(monthly.rows[0][0]).toBe('2025-01');
      expect(monthly.rows[11][0]).toBe('2025-12');
      expect(Number(monthly.rows[11][1])).toBeGreaterThan(0);

      const topProducts = engine.run(orders.queries[3].sql).results[0];
      expect(topProducts.rowCount).toBe(8);
      expect(topProducts.columns).toEqual(['product_name', 'category', 'units_sold', 'revenue']);
    } finally {
      engine.reset();
    }
  });
});