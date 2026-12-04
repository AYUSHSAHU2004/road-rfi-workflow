import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatKmValue } from '../../lib/format.js';
import { dayPosition, formatDay, shortMonth, toChartData } from '../../lib/chartData.js';

/** Plan in neutral grey and dashed, actual in the brand colour and solid. */
// Tailwind slate-500, blue-700 (the brand), slate-200 and slate-900.
export const PLANNED_COLOR = '#64748b';
export const ACTUAL_COLOR = '#1d4ed8';
const GRID_COLOR = '#e2e8f0';
const TODAY_COLOR = '#0f172a';

/** Difference of actual and plan in words. */
function describeGap(actualKm, plannedKm) {
  const gap = Math.round((actualKm - plannedKm) * 1000) / 1000;
  if (gap === 0) return 'On plan';
  return `${formatKmValue(Math.abs(gap))} ${gap < 0 ? 'behind' : 'ahead of'} plan`;
}

/** The values of one month under the pointer. */
export function ChartTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const { label, plannedKm, actualKm } = payload[0].payload;
  return (
    <div className="rounded-md border border-slate-200 bg-white p-2 text-xs shadow">
      <p className="font-semibold">{label}</p>
      <p>Planned: {formatKmValue(plannedKm)}</p>
      {actualKm !== null && (
        <>
          <p>Actual: {formatKmValue(actualKm)}</p>
          <p className="font-medium">{describeGap(actualKm, plannedKm)}</p>
        </>
      )}
    </div>
  );
}

/** Line samples that do not depend on colour: dashed for the plan, solid for the actual. */
export function ChartLegend() {
  const sample = (color, dash) => (
    <svg aria-hidden="true" width="24" height="8">
      <line x1="0" y1="4" x2="24" y2="4" stroke={color} strokeWidth="2.5" strokeDasharray={dash} />
    </svg>
  );
  return (
    <p className="flex flex-wrap gap-4 text-xs text-slate-600">
      <span className="flex items-center gap-1">
        {sample(PLANNED_COLOR, '6 4')} Planned (dashed)
      </span>
      <span className="flex items-center gap-1">{sample(ACTUAL_COLOR)} Actual (solid)</span>
      <span className="flex items-center gap-1">{sample(TODAY_COLOR, '2 2')} As on day</span>
    </p>
  );
}

/**
 * Cumulative km of one layer by month, planned against actual.
 * @param {{
 *   comparison: object,
 *   asOn: string,
 *   yMax?: number,
 *   height?: number,
 *   compact?: boolean,
 * }} props comparison is one layer of GET planned-vs-actual; yMax shares the scale between charts
 */
export default function PlanChart({ comparison, asOn, yMax, height = 300, compact = false }) {
  const months = comparison.points.map(({ month }) => month);
  const data = toChartData(comparison, asOn);
  const today = dayPosition(months, asOn);
  const { code } = comparison.layer;
  const summary =
    `${code}: ${formatKmValue(comparison.todayActualKm)} done, ` +
    `${formatKmValue(comparison.todayPlannedKm)} planned as on ${formatDay(asOn)}`;

  return (
    <figure>
      <figcaption className="sr-only">{summary}</figcaption>
      <div aria-hidden="true" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 16, right: 28, bottom: 0, left: 0 }}>
            <CartesianGrid stroke={GRID_COLOR} vertical={false} />
            <XAxis
              type="number"
              dataKey="x"
              domain={[0, months.length]}
              ticks={months.map((_, i) => i + 1)}
              tickFormatter={(x) => shortMonth(months[x - 1])}
              tick={{ fontSize: compact ? 10 : 12 }}
              interval={compact ? 'preserveStartEnd' : 0}
            />
            <YAxis
              domain={[0, yMax ?? 'auto']}
              tickFormatter={(km) => `${km}`}
              tick={{ fontSize: compact ? 10 : 12 }}
              width={compact ? 32 : 44}
              label={
                compact
                  ? undefined
                  : { value: 'km', angle: -90, position: 'insideLeft', fontSize: 12 }
              }
            />
            <Tooltip content={<ChartTooltip />} />
            {today !== null && (
              <ReferenceLine
                x={today}
                stroke={TODAY_COLOR}
                strokeDasharray="2 2"
                label={
                  compact ? undefined : { value: formatDay(asOn), position: 'top', fontSize: 11 }
                }
              />
            )}
            <Line
              dataKey="plannedKm"
              name="Planned"
              stroke={PLANNED_COLOR}
              strokeWidth={2}
              strokeDasharray="6 4"
              dot={false}
              isAnimationActive={false}
            />
            <Line
              dataKey="actualKm"
              name="Actual"
              stroke={ACTUAL_COLOR}
              strokeWidth={2.5}
              dot={false}
              connectNulls={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
