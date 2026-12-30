import type { ChartConfig, ChartType, QueryResultSet, SqlCell } from './types';

export const CHART_COLORS = [
  '#217a5c',
  '#e39a33',
  '#4f6fd8',
  '#d86a8a',
  '#22a6a1',
  '#8a63d2',
  '#d9583f',
  '#7a9f2f',
  '#3b82b8',
  '#c17b3a',
];

export const OTHER_SLICE_COLOR = '#a7b4ad';

export const CHART_LIMITS: Record<ChartType, number> = {
  bar: 60,
  line: 1000,
  scatter: 2000,
  pie: 8,
};

export type XKind = 'numeric' | 'temporal' | 'category' | 'index';

export interface ChartPoint {
  label: string;
  xRaw: SqlCell;
  /** Parsed numeric X for numeric axes; null when not numeric. */
  xNum: number | null;
  y: number;
}

export interface PieDatum {
  label: string;
  value: number;
  color: string;
}

export interface PreparedChartData {
  type: ChartType;
  points: ChartPoint[];
  pie: PieDatum[];
  xKind: XKind;
  totalRows: number;
  skipped: number;
  limited: boolean;
  notes: string[];
}

export interface NiceScale {
  min: number;
  max: number;
  step: number;
  ticks: number[];
}

/** Parses numeric cells leniently (numbers and numeric strings), rejecting blanks. */
export function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') return null;
    const numeric = Number(trimmed);
    return Number.isFinite(numeric) ? numeric : null;
  }
  return null;
}

export function formatCellForChart(value: SqlCell): string {
  if (value === null || value === undefined) return 'NULL';
  return String(value);
}

const TEMPORAL_RE = /^\d{4}[-/]\d{1,2}(?:[-/]\d{1,2})?(?:[T ]\d{2}:\d{2}(?::\d{2})?)?/;
/**
 * Matches column names that are pure time dimensions such as `month`,
 * `month_num`, `order_date` or `week`. Deliberately does NOT match metric
 * columns that merely have a period suffix (e.g. `study_hours_per_week`).
 */
const TEMPORAL_NAME_RE =
  /^(?:(?:order|event|created|updated|signup|start|end|report|fiscal)[_-])?(?:date|day|month|week|quarter|year|time|timestamp|period)(?:[_-]?(?:num|number|id|no))?$/i;

function isTemporalString(value: SqlCell): boolean {
  return typeof value === 'string' && TEMPORAL_RE.test(value.trim());
}

export function classifyXKind(values: SqlCell[]): XKind {
  if (values.length === 0) return 'category';
  if (values.every((value) => toNumber(value) !== null)) return 'numeric';
  if (values.every((value) => isTemporalString(value))) return 'temporal';
  return 'category';
}

/** Returns true when every non-null value in a result column parses as a number. */
export function isNumericResultColumn(result: QueryResultSet, columnIndex: number): boolean {
  let seen = 0;
  for (const row of result.rows) {
    const value = row[columnIndex];
    if (value === null || value === undefined) continue;
    seen += 1;
    if (toNumber(value) === null) return false;
  }
  return seen > 0;
}

export function numericColumnIndexes(result: QueryResultSet): number[] {
  const indexes: number[] = [];
  result.columns.forEach((_, index) => {
    if (result.columnTypes[index] === 'number' || isNumericResultColumn(result, index)) {
      indexes.push(index);
    }
  });
  return indexes;
}

/** Picks sensible X/Y columns and chart type for a fresh result set. */
export function buildDefaultChartConfig(result: QueryResultSet): ChartConfig {
  if (result.columns.length === 0) return { type: 'bar', x: '', y: '' };

  const numericSet = new Set(numericColumnIndexes(result));
  const numericIndexes = Array.from(numericSet);
  const nonNumericIndexes = result.columns.map((_, index) => index).filter((index) => !numericSet.has(index));

  let xIndex: number;
  let yIndex: number;

  if (numericIndexes.length >= 2 && (nonNumericIndexes.length === 0 || numericSet.has(0))) {
    // Numeric-first results such as (study_hours, avg_score, name) are scatter/line material.
    xIndex = numericIndexes[0];
    yIndex = numericIndexes[1];
  } else if (nonNumericIndexes.length > 0 && numericIndexes.length > 0) {
    xIndex = nonNumericIndexes[0];
    yIndex = numericIndexes[0];
  } else if (numericIndexes.length > 0) {
    xIndex = numericIndexes[0];
    yIndex = numericIndexes[0];
  } else {
    xIndex = 0;
    yIndex = result.columns.length > 1 ? 1 : 0;
  }

  const x = result.columns[xIndex] ?? '';
  const y = result.columns[yIndex] ?? '';

  const xIsNumeric = numericSet.has(xIndex);
  const xValues = result.rows.map((row) => row[xIndex] ?? null);
  const xKind = classifyXKind(xValues);
  const temporalName = TEMPORAL_NAME_RE.test(x);

  let type: ChartType = 'bar';
  if (xKind === 'temporal' || (xIsNumeric && temporalName)) {
    type = 'line';
  } else if (xIsNumeric && numericSet.has(yIndex) && xIndex !== yIndex) {
    type = 'scatter';
  }

  return { type, x, y };
}

/** Keeps a previous config when its columns still exist; otherwise picks a fresh one. */
export function resolveChartConfig(result: QueryResultSet, previous?: ChartConfig): ChartConfig {
  if (
    previous &&
    previous.x &&
    previous.y &&
    result.columns.includes(previous.x) &&
    result.columns.includes(previous.y)
  ) {
    return previous;
  }
  return buildDefaultChartConfig(result);
}

function collectPoints(result: QueryResultSet, xIndex: number, yIndex: number): { points: ChartPoint[]; skipped: number } {
  const points: ChartPoint[] = [];
  let skipped = 0;
  for (const row of result.rows) {
    const rawX = row[xIndex] ?? null;
    const rawY = row[yIndex] ?? null;
    const y = toNumber(rawY);
    if (y === null) {
      skipped += 1;
      continue;
    }
    points.push({
      label: formatCellForChart(rawX),
      xRaw: rawX,
      xNum: toNumber(rawX),
      y,
    });
  }
  return { points, skipped };
}

function limitNote(type: ChartType, limit: number): string {
  if (type === 'pie') return `Showing the largest ${limit - 1} slices plus “Other”.`;
  return `Showing the first ${limit.toLocaleString('en-US')} plotted rows.`;
}

/**
 * Converts a query result into chart-ready points for the selected type.
 * Pure and deterministic so every chart rule is unit-testable.
 */
export function prepareChartData(result: QueryResultSet, config: ChartConfig): PreparedChartData {
  const xIndex = result.columns.indexOf(config.x);
  const yIndex = result.columns.indexOf(config.y);
  const notes: string[] = [];

  if (xIndex < 0 || yIndex < 0) {
    return {
      type: config.type,
      points: [],
      pie: [],
      xKind: 'category',
      totalRows: result.rows.length,
      skipped: 0,
      limited: false,
      notes: ['Pick an X and a Y column to draw a chart.'],
    };
  }

  if (config.type === 'pie') {
    const totals = new Map<string, number>();
    let skipped = 0;
    for (const row of result.rows) {
      const rawY = row[yIndex] ?? null;
      const value = toNumber(rawY);
      const label = formatCellForChart(row[xIndex] ?? null);
      if (value === null || value <= 0) {
        skipped += 1;
        continue;
      }
      totals.set(label, (totals.get(label) ?? 0) + value);
    }

    const sorted = Array.from(totals.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));

    const limit = CHART_LIMITS.pie;
    const limited = sorted.length > limit;
    let slices = sorted;
    if (limited) {
      const top = sorted.slice(0, limit - 1);
      const otherValue = sorted.slice(limit - 1).reduce((sum, item) => sum + item.value, 0);
      slices = [...top, { label: 'Other', value: otherValue }];
      notes.push(limitNote('pie', limit));
    }

    const pie: PieDatum[] = slices.map((slice, index) => ({
      label: slice.label,
      value: slice.value,
      color: slice.label === 'Other' && limited ? OTHER_SLICE_COLOR : CHART_COLORS[index % CHART_COLORS.length],
    }));

    if (skipped > 0) notes.push(`${skipped} row(s) with missing or non-positive values were skipped.`);
    if (result.rows.length > 0 && pie.length === 0) {
      notes.push('A pie chart needs positive numeric values in the Y column.');
    }

    return {
      type: 'pie',
      points: [],
      pie,
      xKind: 'category',
      totalRows: result.rows.length,
      skipped,
      limited,
      notes,
    };
  }

  const { points: collected, skipped: initialSkipped } = collectPoints(result, xIndex, yIndex);
  let skipped = initialSkipped;
  let points = collected;
  let xKind = classifyXKind(points.map((point) => point.xRaw));

  if (config.type === 'line') {
    if (xKind === 'numeric') {
      points = [...points].sort((a, b) => (a.xNum ?? 0) - (b.xNum ?? 0));
    } else if (xKind === 'temporal') {
      points = [...points].sort((a, b) => String(a.xRaw).localeCompare(String(b.xRaw)));
    }
  }

  if (config.type === 'scatter' && xKind !== 'numeric') {
    xKind = 'index';
    points = points.map((point, index) => ({ ...point, xNum: index }));
    notes.push('X values are not numeric, so row index is used on the horizontal axis.');
  }

  if (xKind === 'category' || xKind === 'temporal') {
    points = points.map((point) => ({ ...point, xNum: null }));
  }

  const limit = CHART_LIMITS[config.type];
  const limited = points.length > limit;
  if (limited) {
    points = points.slice(0, limit);
    notes.push(limitNote(config.type, limit));
  }

  if (skipped > 0) notes.push(`${skipped} row(s) with non-numeric Y values were skipped.`);
  if (points.length === 0) {
    notes.push('No numeric values to plot. Check the Y column or aggregate in SQL first.');
  }

  return {
    type: config.type,
    points,
    pie: [],
    xKind,
    totalRows: result.rows.length,
    skipped,
    limited,
    notes,
  };
}

function niceNum(range: number, round: boolean): number {
  if (range <= 0 || !Number.isFinite(range)) return 1;
  const exponent = Math.floor(Math.log10(range));
  const fraction = range / 10 ** exponent;
  let niceFraction: number;
  if (round) {
    if (fraction < 1.5) niceFraction = 1;
    else if (fraction < 3) niceFraction = 2;
    else if (fraction < 7) niceFraction = 5;
    else niceFraction = 10;
  } else if (fraction <= 1) niceFraction = 1;
  else if (fraction <= 2) niceFraction = 2;
  else if (fraction <= 5) niceFraction = 5;
  else niceFraction = 10;
  return niceFraction * 10 ** exponent;
}

/** Produces human-friendly axis bounds and evenly spaced ticks. */
export function niceScale(minValue: number, maxValue: number, tickCount = 5): NiceScale {
  let min = Number.isFinite(minValue) ? minValue : 0;
  let max = Number.isFinite(maxValue) ? maxValue : 1;

  if (min === max) {
    if (min === 0) {
      max = 1;
    } else {
      const padding = Math.abs(min) * 0.1 || 1;
      min -= padding;
      max += padding;
    }
  }

  const range = niceNum(max - min, false);
  const step = niceNum(range / Math.max(1, tickCount - 1), true);
  const niceMin = Math.floor(min / step) * step;
  const niceMax = Math.ceil(max / step) * step;

  const ticks: number[] = [];
  const safeStep = step > 0 ? step : 1;
  for (let value = niceMin; value <= niceMax + safeStep * 0.5; value += safeStep) {
    ticks.push(Number(value.toPrecision(12)));
    if (ticks.length > 50) break;
  }

  return { min: niceMin, max: niceMax, step: safeStep, ticks };
}

const compactFormatter = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const regularFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const tooltipFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 });

export function formatAxisNumber(value: number): string {
  const abs = Math.abs(value);
  if (abs === 0) return '0';
  if (abs >= 10_000) return compactFormatter.format(value);
  if (Number.isInteger(value) && abs >= 1000 && abs < 10_000) return String(value);
  return regularFormatter.format(value);
}

export function formatTooltipNumber(value: number): string {
  return tooltipFormatter.format(value);
}

export function truncateLabel(label: string, maxLength: number): string {
  if (maxLength <= 1) return label.slice(0, Math.max(0, maxLength));
  if (label.length <= maxLength) return label;
  return `${label.slice(0, Math.max(0, maxLength - 1))}…`;
}