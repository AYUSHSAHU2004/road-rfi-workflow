import { memo } from 'react';
import { formatChainage } from '../../lib/chainage.js';
import { styleOf } from './stripStatus.js';

export const AXIS_HEIGHT = 28;
export const ROW_HEIGHT = 36;
export const ROW_GAP = 6;
const FADED = 0.15;
const FONT = 'system-ui, Arial, sans-serif';

/** Height of a strip with this many layers. */
export const stripHeight = (rows) => AXIS_HEIGHT + rows * (ROW_HEIGHT + ROW_GAP);

/** Top of a row. */
export const rowTop = (index) => AXIS_HEIGHT + index * (ROW_HEIGHT + ROW_GAP);

/**
 * What a segment is, in words; also its tooltip.
 * @example "GSB · 10+000 – 10+500 · APPROVED · 500 m · 1 RFI"
 */
export function describeSegment(layerCode, { from, to, status, rfiIds }) {
  const rfis = `${rfiIds.length} ${rfiIds.length === 1 ? 'RFI' : 'RFIs'}`;
  return `${layerCode} · ${formatChainage(from)} – ${formatChainage(to)} · ${status} · ${to - from} m · ${rfis}`;
}

function Axis({ scale, ticks, every, left, width }) {
  return (
    <g aria-hidden="true">
      <line
        x1={left}
        x2={left + width}
        y1={AXIS_HEIGHT - 1}
        y2={AXIS_HEIGHT - 1}
        stroke="#94a3b8"
      />
      {ticks.map((tick, i) => {
        const x = left + scale(tick);
        const anchor = i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle';
        return (
          <g key={tick}>
            <line x1={x} x2={x} y1={AXIS_HEIGHT - 6} y2={AXIS_HEIGHT - 1} stroke="#94a3b8" />
            {i % every === 0 && (
              <text
                x={x}
                y={AXIS_HEIGHT - 10}
                textAnchor={anchor}
                fontSize="11"
                fontFamily={FONT}
                fill="#475569"
              >
                {formatChainage(tick)}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}

/**
 * The strip as SVG: one row per layer, top to bottom as given, one rect per segment. Pure
 * drawing, also used for the PNG export; the screen adds labels, hover and clicks around it.
 * @param {{
 *   rows: Array<{ layer: { code: string }, segments: object[] }>,
 *   scale: (metres: number) => number,
 *   width: number,
 *   ticks: number[],
 *   every?: number,
 *   highlight?: string | null,
 *   labelWidth?: number,
 *   interactive?: boolean,
 *   focus?: { layer: string, from: number, to: number } | null,
 * }} props every: label every n-th tick. labelWidth > 0 draws the layer codes on the left.
 *   interactive makes segments focusable buttons; they carry data-row and data-segment. focus draws
 *   a frame around one stretch of one layer.
 */
function StripSvg({
  rows,
  scale,
  width,
  ticks,
  every = 1,
  highlight = null,
  labelWidth = 0,
  interactive = false,
  focus = null,
}) {
  const focusRow = focus ? rows.findIndex(({ layer }) => layer.code === focus.layer) : -1;
  const height = stripHeight(rows.length);
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={labelWidth + width}
      height={height}
      viewBox={`0 0 ${labelWidth + width} ${height}`}
      role="group"
      aria-label="Strip"
    >
      <defs>
        {/* Variant B: the hatch of AT_RISK work (see stripStatus.js). */}
        <pattern
          id="strip-at-risk"
          width="8"
          height="8"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="8" height="8" fill="#fde68a" />
          <rect width="4" height="8" fill="#dc2626" />
        </pattern>
      </defs>
      <Axis scale={scale} ticks={ticks} every={every} left={labelWidth} width={width} />
      {rows.map(({ layer, segments }, r) => (
        <g key={layer.code} data-layer={layer.code}>
          {labelWidth > 0 && (
            <text
              x={8}
              y={rowTop(r) + ROW_HEIGHT / 2 + 4}
              fontSize="12"
              fontWeight="600"
              fontFamily={FONT}
              fill="#0f172a"
            >
              {layer.code}
            </text>
          )}
          {segments.map((segment, s) => {
            const label = describeSegment(layer.code, segment);
            return (
              <rect
                key={segment.from}
                data-row={r}
                data-segment={s}
                data-status={segment.status}
                x={labelWidth + scale(segment.from)}
                y={rowTop(r)}
                width={Math.max(scale(segment.to) - scale(segment.from), 0)}
                height={ROW_HEIGHT}
                fill={styleOf(segment.status).fill}
                fillOpacity={highlight && highlight !== segment.status ? FADED : 1}
                stroke={styleOf(segment.status).stroke ?? '#ffffff'}
                strokeWidth={1}
                strokeDasharray={styleOf(segment.status).dash}
                {...(interactive && {
                  tabIndex: 0,
                  role: 'button',
                  'aria-label': label,
                  className:
                    'cursor-pointer outline-none focus:stroke-slate-900 focus:[stroke-width:3]',
                })}
              />
            );
          })}
        </g>
      ))}
      {focusRow >= 0 && (
        <rect
          data-focus={focus.layer}
          x={labelWidth + scale(focus.from)}
          y={rowTop(focusRow) - 3}
          width={scale(focus.to) - scale(focus.from)}
          height={ROW_HEIGHT + 6}
          fill="none"
          stroke="#0f172a"
          strokeWidth={2.5}
          strokeDasharray="6 3"
          pointerEvents="none"
        />
      )}
    </svg>
  );
}

export default memo(StripSvg);
