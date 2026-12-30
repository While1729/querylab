import { describe, expect, it } from 'vitest';
import {
  buildDefaultChartConfig,
  classifyXKind,
  formatAxisNumber,
  formatTooltipNumber,
  niceScale,
  numericColumnIndexes,
  prepareChartData,
  resolveChartConfig,
  toNumber,
  truncateLabel,
} from '../chartData';
import type { ChartConfig, QueryResultSet } from '../types';

function makeResult(
  columns: string[],
  rows: Array<Array<string | number | null>>,
  columnTypes?: QueryResultSet['columnTypes'],
): QueryResultSet {
  const types =
    columnTypes ??
    columns.map((_, index) => {
      const first = rows.find((row) => row[index] !== null)?.[index];
      if (typeof first === 'number') return 'number';
      if (typeof first === 'string') return 'string';
      return 'null';
    });
  return {
    statementIndex: 0,
    statement: 'SELECT ...',
    startLine: 1,
    endLine: 1,
    kind: 'rows',
    columns,
    columnTypes: types,
    rows,
    rowCount: rows.length,
    truncated: false,
    durationMs: 1,
    affectedRows: 0,
    message: '',
  };
}

describe('chart defaults', () => {
  it('picks bar for categorical X, line for temporal X, and scatter for numeric/numeric', () => {
    const categorical = makeResult(
      ['region', 'revenue'],
      [
        ['North', 120],
        ['South', 80],
      ],
      ['string', 'number'],
    );
    expect(buildDefaultChartConfig(categorical)).toEqual({ type: 'bar', x: 'region', y: 'revenue' });

    const temporal = makeResult(
      ['month', 'revenue'],
      [
        ['2025-01', 10],
        ['2025-02', 12],
      ],
      ['string', 'number'],
    );
    expect(buildDefaultChartConfig(temporal)).toEqual({ type: 'line', x: 'month', y: 'revenue' });

    const numeric = makeResult(
      ['study_hours', 'avg_score', 'full_name'],
      [
        [10, 82, 'Ada'],
        [15, 91, 'Lin'],
      ],
      ['number', 'number', 'string'],
    );
    expect(buildDefaultChartConfig(numeric)).toEqual({ type: 'scatter', x: 'study_hours', y: 'avg_score' });

    const numericMonth = makeResult(
      ['month_num', 'revenue'],
      [
        [1, 10],
        [2, 12],
      ],
      ['number', 'number'],
    );
    expect(buildDefaultChartConfig(numericMonth).type).toBe('line');

    // A metric whose name ends with a time unit is still a numeric X, not a time axis.
    const weeklyHours = makeResult(
      ['study_hours_per_week', 'avg_score', 'full_name'],
      [
        [12.5, 84.2, 'Ada'],
        [9, 78.4, 'Lin'],
      ],
      ['number', 'number', 'string'],
    );
    expect(buildDefaultChartConfig(weeklyHours)).toEqual({
      type: 'scatter',
      x: 'study_hours_per_week',
      y: 'avg_score',
    });
  });

  it('resolves existing configs only when columns still exist', () => {
    const result = makeResult(['region', 'revenue'], [['North', 10]], ['string', 'number']);
    const previous: ChartConfig = { type: 'pie', x: 'region', y: 'revenue' };
    expect(resolveChartConfig(result, previous)).toBe(previous);
    expect(resolveChartConfig(result, { type: 'pie', x: 'gone', y: 'revenue' }).type).toBe('bar');
  });

  it('detects numeric columns including numeric strings', () => {
    const result = makeResult(
      ['label', 'amount', 'mixed', 'empty'],
      [
        ['a', '10.5', 1, null],
        ['b', '20', 'n/a', null],
      ],
      ['string', 'string', 'mixed', 'null'],
    );
    expect(numericColumnIndexes(result)).toEqual([1]);
    expect(toNumber('  12.5 ')).toBe(12.5);
    expect(toNumber('abc')).toBeNull();
    expect(toNumber(null)).toBeNull();
    expect(classifyXKind(['2025-01-01', '2025-02-01'])).toBe('temporal');
    expect(classifyXKind([1, '2', 3])).toBe('numeric');
  });
});

describe('prepareChartData', () => {
  it('filters non-numeric Y values for bar charts and keeps row order', () => {
    const result = makeResult(
      ['region', 'revenue'],
      [
        ['West', 30],
        ['East', 'oops'],
        ['North', 10],
        ['South', null],
      ],
      ['string', 'mixed'],
    );
    const data = prepareChartData(result, { type: 'bar', x: 'region', y: 'revenue' });
    expect(data.points.map((point) => [point.label, point.y])).toEqual([
      ['West', 30],
      ['North', 10],
    ]);
    expect(data.skipped).toBe(2);
    expect(data.limited).toBe(false);
    expect(data.notes.join(' ')).toContain('2 row(s)');
  });

  it('sorts numeric and temporal X values for line charts', () => {
    const numeric = prepareChartData(
      makeResult(
        ['x', 'y'],
        [
          [3, 30],
          [1, 10],
          [2, 20],
        ],
        ['number', 'number'],
      ),
      { type: 'line', x: 'x', y: 'y' },
    );
    expect(numeric.xKind).toBe('numeric');
    expect(numeric.points.map((point) => point.xNum)).toEqual([1, 2, 3]);

    const temporal = prepareChartData(
      makeResult(
        ['week', 'stars'],
        [
          ['2025-10-06', 20],
          ['2025-09-29', 10],
        ],
        ['string', 'number'],
      ),
      { type: 'line', x: 'week', y: 'stars' },
    );
    expect(temporal.xKind).toBe('temporal');
    expect(temporal.points.map((point) => point.label)).toEqual(['2025-09-29', '2025-10-06']);
  });

  it('falls back to row index for scatter charts with non-numeric X', () => {
    const data = prepareChartData(
      makeResult(
        ['name', 'score'],
        [
          ['Ada', 91],
          ['Lin', 84],
          ['Sam', 77],
        ],
        ['string', 'number'],
      ),
      { type: 'scatter', x: 'name', y: 'score' },
    );
    expect(data.xKind).toBe('index');
    expect(data.points.map((point) => point.xNum)).toEqual([0, 1, 2]);
    expect(data.notes.join(' ')).toContain('row index');
  });

  it('caps large series and reports it', () => {
    const rows = Array.from({ length: 75 }, (_, index) => [`c${index}`, index + 1] as [string, number]);
    const data = prepareChartData(makeResult(['cat', 'value'], rows, ['string', 'number']), {
      type: 'bar',
      x: 'cat',
      y: 'value',
    });
    expect(data.points).toHaveLength(60);
    expect(data.limited).toBe(true);
    expect(data.notes.join(' ')).toContain('first 60');
  });

  it('aggregates duplicate pie labels, filters non-positive values, and groups the tail into Other', () => {
    const rows: Array<[string, number | null]> = [
      ['A', 10],
      ['A', 5],
      ['B', 30],
      ['C', 25],
      ['D', 20],
      ['E', 15],
      ['F', 12],
      ['G', 8],
      ['H', 6],
      ['I', 4],
      ['J', 2],
      ['zero', 0],
      ['neg', -5],
      ['missing', null],
    ];
    const data = prepareChartData(makeResult(['label', 'value'], rows, ['string', 'number']), {
      type: 'pie',
      x: 'label',
      y: 'value',
    });
    expect(data.pie).toHaveLength(8);
    expect(data.pie[0]).toMatchObject({ label: 'B', value: 30 });
    expect(data.pie[1]).toMatchObject({ label: 'C', value: 25 });
    expect(data.pie[7].label).toBe('Other');
    expect(data.pie[7].value).toBe(6 + 4 + 2);
    expect(data.pie.find((slice) => slice.label === 'A')?.value).toBe(15);
    expect(data.skipped).toBe(3);
    expect(data.limited).toBe(true);
    expect(data.notes.join(' ')).toContain('Other');
  });

  it('returns friendly notes for missing columns or empty numeric values', () => {
    const result = makeResult(['name'], [['Ada']], ['string']);
    const missing = prepareChartData(result, { type: 'bar', x: 'name', y: 'score' });
    expect(missing.points).toEqual([]);
    expect(missing.notes[0]).toContain('Pick an X');

    const noNumbers = prepareChartData(result, { type: 'pie', x: 'name', y: 'name' });
    expect(noNumbers.pie).toEqual([]);
    expect(noNumbers.notes.join(' ')).toContain('positive numeric values');
  });
});

describe('axis helpers', () => {
  it('builds nice scales that contain the data', () => {
    const scale = niceScale(0, 97);
    expect(scale.min).toBe(0);
    expect(scale.max).toBe(100);
    expect(scale.ticks).toEqual([0, 20, 40, 60, 80, 100]);

    const flat = niceScale(5, 5);
    expect(flat.min).toBeLessThan(5);
    expect(flat.max).toBeGreaterThan(5);
    expect(flat.ticks.length).toBeGreaterThan(2);

    const negative = niceScale(-13, 42);
    expect(negative.min).toBeLessThanOrEqual(-13);
    expect(negative.max).toBeGreaterThanOrEqual(42);
  });

  it('formats numbers and labels for axes and tooltips', () => {
    expect(formatAxisNumber(2025)).toBe('2025');
    expect(formatAxisNumber(12500)).toBe('12.5K');
    expect(formatAxisNumber(12.345)).toBe('12.35');
    expect(formatAxisNumber(0)).toBe('0');
    expect(formatTooltipNumber(12345.67891)).toBe('12,345.6789');
    expect(truncateLabel('A very long category name', 10)).toBe('A very lo…');
    expect(truncateLabel('short', 10)).toBe('short');
  });
});