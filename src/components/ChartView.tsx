import { useId, useRef, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { useElementWidth } from '../hooks/useElementWidth';
import { formatAxisNumber, formatTooltipNumber, niceScale, truncateLabel } from '../lib/chartData';
import type { ChartPoint, PieDatum, PreparedChartData } from '../lib/chartData';

interface ChartViewProps {
  data: PreparedChartData;
  xLabel: string;
  yLabel: string;
}

interface HoverState {
  x: number;
  y: number;
  title: string;
  value: string;
  color: string;
}

interface PointerLike {
  clientX: number;
  clientY: number;
}

type HoverCallback = (
  event: PointerLike,
  title: string,
  value: number,
  color: string,
  valueText?: string,
) => void;

const PRIMARY = '#277e5f';
const PRIMARY_LIGHT = '#3ea47f';
const PRIMARY_DARK = '#1d6048';
const ACCENT = '#e39a33';
const GRID = '#e7ebe4';
const AXIS = '#87978e';
const TEXT = '#263c34';
const MUTED = '#7b8d84';
const FONT = 'Inter, "Segoe UI", system-ui, sans-serif';

function ChartHeading({
  x,
  y,
  primary,
  secondary,
  connector,
}: {
  x: number;
  y: number;
  primary: string;
  secondary: string;
  connector: string;
}) {
  return (
    <text x={x} y={y} fontFamily={FONT} fontSize="12.5">
      <tspan fontWeight="650" fill={TEXT}>
        {truncateLabel(primary, 24)}
      </tspan>
      <tspan fill={MUTED}>{`  ${connector}  `}</tspan>
      <tspan fill={MUTED}>{truncateLabel(secondary, 26)}</tspan>
    </text>
  );
}

// ---------------------------------------------------------------------------
// Bar chart
// ---------------------------------------------------------------------------

function BarChart({
  points,
  width,
  xLabel,
  yLabel,
  gradientId,
  onHover,
  onLeave,
}: {
  points: ChartPoint[];
  width: number;
  xLabel: string;
  yLabel: string;
  gradientId: string;
  onHover: HoverCallback;
  onLeave: () => void;
}) {
  const compact = width < 560;
  const height = compact ? 326 : 372;
  const margin = { top: 46, right: 16, bottom: 72, left: compact ? 48 : 62 };
  const plotW = Math.max(100, width - margin.left - margin.right);
  const plotH = height - margin.top - margin.bottom;
  const left = margin.left;
  const top = margin.top;

  const values = points.map((point) => point.y);
  const scale = niceScale(Math.min(0, ...values), Math.max(0, ...values), compact ? 4 : 5);
  const yPos = (value: number) => top + ((scale.max - value) / (scale.max - scale.min)) * plotH;
  const zeroY = yPos(0);

  const count = points.length;
  const band = plotW / Math.max(1, count);
  const barWidth = Math.max(2, Math.min(46, band * 0.58));
  const labels = points.map((point) => truncateLabel(point.label, 18));
  const longestLabel = Math.max(4, ...labels.map((label) => label.length));
  const estimatedLabelWidth = longestLabel * 6.1;
  const rotate = count > 1 && estimatedLabelWidth + 12 > band;
  const maxLabels = rotate
    ? Math.max(2, Math.floor(plotW / 34))
    : Math.max(2, Math.floor(plotW / (estimatedLabelWidth + 16)));
  const labelStep = Math.max(1, Math.ceil(count / maxLabels));
  const showValueLabels = count <= 10 && band >= 30;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="ql-chart-svg block max-w-full"
      role="img"
      aria-label={`Bar chart of ${yLabel} by ${xLabel}`}
      data-testid="chart-svg"
      data-chart-type="bar"
    >
      <defs>
        <linearGradient id={`${gradientId}-bar`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={PRIMARY_LIGHT} />
          <stop offset="100%" stopColor={PRIMARY_DARK} />
        </linearGradient>
      </defs>

      <ChartHeading x={left} y={22} primary={yLabel} secondary={xLabel} connector="by" />

      {scale.ticks.map((tick) => {
        const y = yPos(tick);
        return (
          <g key={tick}>
            <line
              x1={left}
              x2={left + plotW}
              y1={y}
              y2={y}
              stroke={GRID}
              strokeWidth={1}
              strokeDasharray={tick === 0 ? undefined : '3 5'}
            />
            <text x={left - 8} y={y + 3.5} textAnchor="end" fontFamily={FONT} fontSize="10.5" fill={AXIS}>
              {formatAxisNumber(tick)}
            </text>
          </g>
        );
      })}

      {points.map((point, index) => {
        const centerX = left + band * (index + 0.5);
        const valueY = yPos(point.y);
        const barTop = Math.min(valueY, zeroY);
        const barHeight = Math.max(1, Math.abs(zeroY - valueY));
        return (
          <g key={`${point.label}-${index}`}>
            <rect
              className="ql-bar"
              x={centerX - barWidth / 2}
              y={barTop}
              width={barWidth}
              height={barHeight}
              rx={Math.min(4, barWidth / 2)}
              fill={`url(#${gradientId}-bar)`}
              style={{ animationDelay: `${Math.min(index, 24) * 16}ms` }}
            />
            {showValueLabels && (
              <text
                x={centerX}
                y={point.y >= 0 ? barTop - 7 : barTop + barHeight + 13}
                textAnchor="middle"
                fontFamily={FONT}
                fontSize="10.5"
                fontWeight="600"
                fill={TEXT}
              >
                {formatAxisNumber(point.y)}
              </text>
            )}
            {index % labelStep === 0 && (
              <text
                x={centerX}
                y={rotate ? top + plotH + 18 : top + plotH + 21}
                textAnchor={rotate ? 'end' : 'middle'}
                fontFamily={FONT}
                fontSize="10.5"
                fill={MUTED}
                transform={rotate ? `rotate(-34 ${centerX} ${top + plotH + 18})` : undefined}
              >
                {labels[index]}
              </text>
            )}
            <rect
              x={left + band * index}
              y={top}
              width={band}
              height={plotH}
              fill="transparent"
              onMouseEnter={(event) => onHover(event, point.label, point.y, PRIMARY)}
              onMouseMove={(event) => onHover(event, point.label, point.y, PRIMARY)}
              onMouseLeave={onLeave}
            />
          </g>
        );
      })}

      <line x1={left} x2={left + plotW} y1={zeroY} y2={zeroY} stroke="#c9d5ce" strokeWidth={1} />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Line chart
// ---------------------------------------------------------------------------

function LineChart({
  points,
  width,
  xKind,
  xLabel,
  yLabel,
  gradientId,
  onHover,
  onLeave,
}: {
  points: ChartPoint[];
  width: number;
  xKind: PreparedChartData['xKind'];
  xLabel: string;
  yLabel: string;
  gradientId: string;
  onHover: HoverCallback;
  onLeave: () => void;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const compact = width < 560;
  const count = points.length;
  const numericX = xKind === 'numeric';
  const labels = points.map((point) => truncateLabel(point.label, 16));
  const longestLabel = Math.max(4, ...labels.map((label) => label.length));
  const rotateX = !numericX && xKind === 'category' && longestLabel > 8;
  const height = compact ? 326 : 372;
  const margin = { top: 46, right: 22, bottom: rotateX ? 76 : 58, left: compact ? 48 : 62 };
  const plotW = Math.max(100, width - margin.left - margin.right);
  const plotH = height - margin.top - margin.bottom;
  const left = margin.left;
  const top = margin.top;

  const yValues = points.map((point) => point.y);
  const rawMinY = Math.min(...yValues);
  const rawMaxY = Math.max(...yValues);
  const spanY = rawMaxY - rawMinY || Math.abs(rawMaxY) || 1;
  const yScale = niceScale(rawMinY - spanY * 0.08, rawMaxY + spanY * 0.08, compact ? 4 : 5);
  const yPos = (value: number) => top + ((yScale.max - value) / (yScale.max - yScale.min)) * plotH;

  const xNumericValues = points.map((point) => point.xNum ?? 0);
  const xScale = numericX
    ? niceScale(Math.min(...xNumericValues), Math.max(...xNumericValues), compact ? 4 : 5)
    : null;
  const xPos = (point: ChartPoint, index: number): number => {
    if (xScale) {
      const xValue = point.xNum ?? 0;
      return left + ((xValue - xScale.min) / (xScale.max - xScale.min)) * plotW;
    }
    if (count === 1) return left + plotW / 2;
    return left + (index / (count - 1)) * plotW;
  };

  const coords = points.map((point, index) => ({
    x: xPos(point, index),
    y: yPos(point.y),
  }));

  const linePath = coords
    .map((coord, index) => `${index === 0 ? 'M' : 'L'} ${coord.x.toFixed(2)} ${coord.y.toFixed(2)}`)
    .join(' ');
  const baselineY = top + plotH;
  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(2)} ${baselineY} L ${coords[0].x.toFixed(2)} ${baselineY} Z`
      : '';
  const showDots = count <= 90;

  const xTicks: Array<{ position: number; label: string }> = [];
  if (xScale) {
    for (const tick of xScale.ticks) {
      xTicks.push({
        position: left + ((tick - xScale.min) / (xScale.max - xScale.min)) * plotW,
        label: formatAxisNumber(tick),
      });
    }
  } else {
    const tickCount = Math.max(2, Math.min(count, compact ? 4 : 6));
    const seen = new Set<number>();
    for (let i = 0; i < tickCount; i += 1) {
      const index = tickCount === 1 ? 0 : Math.round((i * (count - 1)) / (tickCount - 1));
      if (seen.has(index)) continue;
      seen.add(index);
      xTicks.push({ position: coords[index].x, label: labels[index] });
    }
  }

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="ql-chart-svg block max-w-full"
      role="img"
      aria-label={`Line chart of ${yLabel} by ${xLabel}`}
      data-testid="chart-svg"
      data-chart-type="line"
    >
      <defs>
        <linearGradient id={`${gradientId}-area`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={PRIMARY} stopOpacity="0.24" />
          <stop offset="100%" stopColor={PRIMARY} stopOpacity="0.015" />
        </linearGradient>
      </defs>

      <ChartHeading x={left} y={22} primary={yLabel} secondary={xLabel} connector="by" />

      {yScale.ticks.map((tick) => (
        <g key={tick}>
          <line
            x1={left}
            x2={left + plotW}
            y1={yPos(tick)}
            y2={yPos(tick)}
            stroke={GRID}
            strokeWidth={1}
            strokeDasharray="3 5"
          />
          <text x={left - 8} y={yPos(tick) + 3.5} textAnchor="end" fontFamily={FONT} fontSize="10.5" fill={AXIS}>
            {formatAxisNumber(tick)}
          </text>
        </g>
      ))}

      {xTicks.map((tick, index) => (
        <text
          key={`${tick.label}-${index}`}
          x={tick.position}
          y={top + plotH + (rotateX ? 20 : 21)}
          textAnchor={rotateX ? 'end' : index === 0 && !xScale && count > 2 ? 'start' : 'middle'}
          fontFamily={FONT}
          fontSize="10.5"
          fill={MUTED}
          transform={rotateX ? `rotate(-28 ${tick.position} ${top + plotH + 20})` : undefined}
        >
          {tick.label}
        </text>
      ))}
      <line x1={left} x2={left + plotW} y1={baselineY} y2={baselineY} stroke="#c9d5ce" strokeWidth={1} />

      {areaPath && <path d={areaPath} fill={`url(#${gradientId}-area)`} />}
      {count > 1 && (
        <path
          d={linePath}
          fill="none"
          stroke={PRIMARY}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}

      {activeIndex !== null && coords[activeIndex] && (
        <line
          x1={coords[activeIndex].x}
          x2={coords[activeIndex].x}
          y1={top}
          y2={baselineY}
          stroke={PRIMARY}
          strokeOpacity="0.22"
          strokeDasharray="3 4"
        />
      )}

      {points.map((point, index) => {
        const coord = coords[index];
        const isActive = activeIndex === index;
        return (
          <g key={`${point.label}-${index}`}>
            {showDots && (
              <circle
                cx={coord.x}
                cy={coord.y}
                r={isActive ? 5.2 : 3.4}
                fill={isActive ? PRIMARY_DARK : PRIMARY}
                stroke="#ffffff"
                strokeWidth="1.8"
                pointerEvents="none"
              />
            )}
            {isActive && !showDots && (
              <circle cx={coord.x} cy={coord.y} r="4.5" fill={PRIMARY} stroke="#ffffff" strokeWidth="1.8" pointerEvents="none" />
            )}
            <circle
              cx={coord.x}
              cy={coord.y}
              r="10"
              fill="transparent"
              onMouseEnter={(event) => {
                setActiveIndex(index);
                onHover(event, point.label, point.y, PRIMARY);
              }}
              onMouseMove={(event) => onHover(event, point.label, point.y, PRIMARY)}
              onMouseLeave={() => {
                setActiveIndex(null);
                onLeave();
              }}
            />
          </g>
        );
      })}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Scatter chart
// ---------------------------------------------------------------------------

function ScatterChart({
  points,
  width,
  xLabel,
  yLabel,
  onHover,
  onLeave,
}: {
  points: ChartPoint[];
  width: number;
  xLabel: string;
  yLabel: string;
  onHover: HoverCallback;
  onLeave: () => void;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const compact = width < 560;
  const height = compact ? 326 : 372;
  const margin = { top: 46, right: 22, bottom: 46, left: compact ? 48 : 62 };
  const plotW = Math.max(100, width - margin.left - margin.right);
  const plotH = height - margin.top - margin.bottom;
  const left = margin.left;
  const top = margin.top;

  const xValues = points.map((point) => point.xNum ?? 0);
  const yValues = points.map((point) => point.y);
  const xScale = niceScale(Math.min(...xValues), Math.max(...xValues), compact ? 4 : 5);
  const yScale = niceScale(Math.min(...yValues), Math.max(...yValues), compact ? 4 : 5);
  const xPos = (value: number) => left + ((value - xScale.min) / (xScale.max - xScale.min)) * plotW;
  const yPos = (value: number) => top + ((yScale.max - value) / (yScale.max - yScale.min)) * plotH;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="ql-chart-svg block max-w-full"
      role="img"
      aria-label={`Scatter chart of ${yLabel} versus ${xLabel}`}
      data-testid="chart-svg"
      data-chart-type="scatter"
    >
      <ChartHeading x={left} y={22} primary={yLabel} secondary={xLabel} connector="vs" />

      {yScale.ticks.map((tick) => (
        <g key={`y-${tick}`}>
          <line x1={left} x2={left + plotW} y1={yPos(tick)} y2={yPos(tick)} stroke={GRID} strokeWidth={1} strokeDasharray="3 5" />
          <text x={left - 8} y={yPos(tick) + 3.5} textAnchor="end" fontFamily={FONT} fontSize="10.5" fill={AXIS}>
            {formatAxisNumber(tick)}
          </text>
        </g>
      ))}
      {xScale.ticks.map((tick) => (
        <g key={`x-${tick}`}>
          <line x1={xPos(tick)} x2={xPos(tick)} y1={top} y2={top + plotH} stroke={GRID} strokeWidth={1} strokeDasharray="3 5" />
          <text x={xPos(tick)} y={top + plotH + 20} textAnchor="middle" fontFamily={FONT} fontSize="10.5" fill={AXIS}>
            {formatAxisNumber(tick)}
          </text>
        </g>
      ))}
      <line x1={left} x2={left + plotW} y1={top + plotH} y2={top + plotH} stroke="#c9d5ce" strokeWidth={1} />

      {points.map((point, index) => {
        const cx = xPos(point.xNum ?? 0);
        const cy = yPos(point.y);
        const isActive = activeIndex === index;
        return (
          <g key={`${point.label}-${index}`}>
            <circle
              cx={cx}
              cy={cy}
              r={isActive ? 6.4 : 4.4}
              fill={ACCENT}
              fillOpacity={isActive ? 0.95 : 0.78}
              stroke="#ffffff"
              strokeWidth="1.2"
              pointerEvents="none"
            />
            <circle
              cx={cx}
              cy={cy}
              r="11"
              fill="transparent"
              onMouseEnter={(event) => {
                setActiveIndex(index);
                onHover(event, point.label, point.y, ACCENT);
              }}
              onMouseMove={(event) => onHover(event, point.label, point.y, ACCENT)}
              onMouseLeave={() => {
                setActiveIndex(null);
                onLeave();
              }}
            />
          </g>
        );
      })}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Pie / donut chart
// ---------------------------------------------------------------------------

function polar(cx: number, cy: number, radius: number, angle: number): { x: number; y: number } {
  return { x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) };
}

function donutSlicePath(
  cx: number,
  cy: number,
  outerRadius: number,
  innerRadius: number,
  startAngle: number,
  endAngle: number,
): string {
  const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
  const p1 = polar(cx, cy, outerRadius, startAngle);
  const p2 = polar(cx, cy, outerRadius, endAngle);
  const p3 = polar(cx, cy, innerRadius, endAngle);
  const p4 = polar(cx, cy, innerRadius, startAngle);
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${outerRadius} ${outerRadius} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function PieChart({
  slices,
  width,
  xLabel,
  yLabel,
  onHover,
  onLeave,
}: {
  slices: PieDatum[];
  width: number;
  xLabel: string;
  yLabel: string;
  onHover: HoverCallback;
  onLeave: () => void;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const compact = width < 640;
  const total = slices.reduce((sum, slice) => sum + slice.value, 0) || 1;
  const height = compact ? 306 + slices.length * 27 + 14 : 372;
  const outerRadius = compact ? Math.min(92, width * 0.27) : Math.min(104, (height - 96) / 2);
  const innerRadius = outerRadius * 0.62;
  const cx = compact ? width / 2 : (width - 252) / 2 + 12;
  const cy = compact ? 170 : 200;
  const legendX = compact ? 26 : width - 232;
  const legendY = compact ? 296 : 64;
  const itemHeight = compact ? 27 : 38;
  const maxLegendChars = Math.max(6, Math.floor((compact ? width - 52 - 78 : 186) / 6.2));

  let cursor = -Math.PI / 2;
  const arcs = slices.map((slice) => {
    const angle = (slice.value / total) * Math.PI * 2;
    const startAngle = cursor;
    const endAngle = cursor + angle;
    cursor = endAngle;
    return { slice, startAngle, endAngle, percent: (slice.value / total) * 100 };
  });

  const triggerHover = (event: PointerLike, slice: PieDatum, percent: number) => {
    onHover(event, slice.label, slice.value, slice.color, `${formatTooltipNumber(slice.value)} · ${percent.toFixed(1)}%`);
  };

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="ql-chart-svg block max-w-full"
      role="img"
      aria-label={`Donut chart of ${yLabel} by ${xLabel}`}
      data-testid="chart-svg"
      data-chart-type="pie"
    >
      <ChartHeading x={22} y={22} primary={yLabel} secondary={xLabel} connector="by" />

      {arcs.length === 1 ? (
        <circle
          className="ql-mark cursor-default"
          cx={cx}
          cy={cy}
          r={(outerRadius + innerRadius) / 2}
          fill="none"
          stroke={arcs[0].slice.color}
          strokeWidth={outerRadius - innerRadius}
          opacity={activeIndex === null || activeIndex === 0 ? 1 : 0.55}
          onMouseEnter={(event) => {
            setActiveIndex(0);
            triggerHover(event, arcs[0].slice, arcs[0].percent);
          }}
          onMouseMove={(event) => triggerHover(event, arcs[0].slice, arcs[0].percent)}
          onMouseLeave={() => {
            setActiveIndex(null);
            onLeave();
          }}
        />
      ) : (
        arcs.map((arc, index) => (
          <path
            key={`${arc.slice.label}-${index}`}
            className="ql-mark cursor-default"
            d={donutSlicePath(cx, cy, outerRadius, innerRadius, arc.startAngle, arc.endAngle)}
            fill={arc.slice.color}
            stroke="#ffffff"
            strokeWidth="2"
            strokeLinejoin="round"
            opacity={activeIndex === null || activeIndex === index ? 1 : 0.55}
            onMouseEnter={(event) => {
              setActiveIndex(index);
              triggerHover(event, arc.slice, arc.percent);
            }}
            onMouseMove={(event) => triggerHover(event, arc.slice, arc.percent)}
            onMouseLeave={() => {
              setActiveIndex(null);
              onLeave();
            }}
          />
        ))
      )}

      <text x={cx} y={cy + 2} textAnchor="middle" fontFamily={FONT} fontSize={compact ? 21 : 24} fontWeight="700" fill={TEXT}>
        {formatAxisNumber(total)}
      </text>
      <text x={cx} y={cy + 20} textAnchor="middle" fontFamily={FONT} fontSize="9" fontWeight="600" letterSpacing="0.16em" fill={MUTED}>
        TOTAL
      </text>

      {arcs.map((arc, index) => {
        const baseY = legendY + index * itemHeight;
        const labelText = truncateLabel(arc.slice.label, Math.min(compact ? 26 : 24, maxLegendChars));
        return (
          <g key={`legend-${arc.slice.label}-${index}`}>
            <rect x={legendX} y={compact ? baseY - 8 : baseY - 9} width="10" height="10" rx="3" fill={arc.slice.color} />
            <text x={legendX + 18} y={baseY} fontFamily={FONT} fontSize="11.5" fontWeight="500" fill={TEXT}>
              {labelText}
            </text>
            {compact ? (
              <text x={width - 26} y={baseY} textAnchor="end" fontFamily={FONT} fontSize="11.5" fontWeight="600" fill={TEXT}>
                {arc.percent.toFixed(1)}%
              </text>
            ) : (
              <text x={legendX + 18} y={baseY + 15.5} fontFamily={FONT} fontSize="10.5" fill={MUTED}>
                {formatTooltipNumber(arc.slice.value)} · {arc.percent.toFixed(1)}%
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// ChartView
// ---------------------------------------------------------------------------

export function ChartView({ data, xLabel, yLabel }: ChartViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const width = useElementWidth(containerRef, 760);
  const gradientId = `ql-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [hover, setHover] = useState<HoverState | null>(null);

  const handleHover: HoverCallback = (event, title, value, color, valueText) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    setHover({
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
      title,
      value: valueText ?? formatTooltipNumber(value),
      color,
    });
  };

  const isEmpty = data.type === 'pie' ? data.pie.length === 0 : data.points.length === 0;

  return (
    <div ref={containerRef} className="relative w-full select-none" data-testid="chart-container">
      {isEmpty ? (
        <div
          className="flex min-h-[280px] flex-col items-center justify-center rounded-xl border border-dashed border-line bg-paper/50 px-6 py-12 text-center"
          data-testid="chart-empty"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-ink-300 shadow-sm">
            <BarChart3 className="h-5 w-5" />
          </span>
          <p className="mt-3 text-sm font-medium text-ink-700">Nothing to plot yet</p>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-ink-400">
            {data.notes[0] ?? 'Pick numeric columns for the X and Y axes, or adjust your query.'}
          </p>
        </div>
      ) : data.type === 'bar' ? (
        <BarChart
          points={data.points}
          width={width}
          xLabel={xLabel}
          yLabel={yLabel}
          gradientId={gradientId}
          onHover={handleHover}
          onLeave={() => setHover(null)}
        />
      ) : data.type === 'line' ? (
        <LineChart
          points={data.points}
          width={width}
          xKind={data.xKind}
          xLabel={xLabel}
          yLabel={yLabel}
          gradientId={gradientId}
          onHover={handleHover}
          onLeave={() => setHover(null)}
        />
      ) : data.type === 'scatter' ? (
        <ScatterChart
          points={data.points}
          width={width}
          xLabel={xLabel}
          yLabel={yLabel}
          onHover={handleHover}
          onLeave={() => setHover(null)}
        />
      ) : (
        <PieChart
          slices={data.pie}
          width={width}
          xLabel={xLabel}
          yLabel={yLabel}
          onHover={handleHover}
          onLeave={() => setHover(null)}
        />
      )}

      {hover && (
        <div
          className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-full rounded-xl border border-white/10 bg-ink-950/95 px-3 py-2 text-xs text-white shadow-lift"
          style={{
            left: Math.min(Math.max(hover.x, 96), Math.max(96, width - 96)),
            top: Math.max(hover.y - 14, 64),
          }}
          role="tooltip"
        >
          <div className="flex items-center gap-1.5 text-[10.5px] text-white/65">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: hover.color }} />
            <span className="max-w-[190px] truncate">{hover.title}</span>
          </div>
          <div className="mt-0.5 font-mono text-[13px] font-semibold tabular-nums text-white">{hover.value}</div>
        </div>
      )}
    </div>
  );
}