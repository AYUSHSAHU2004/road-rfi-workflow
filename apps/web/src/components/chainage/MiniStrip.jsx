import { subtract } from '@rfi/shared';
import { formatChainage, formatRange } from '../../lib/chainage.js';

const WIDTH = 1000;
const HEIGHT = 24;

/** Share of the width that a label needs, so that two do not overlap. */
const MIN_LABEL_DISTANCE = 0.14;

/** Positions for labels: both ends, and the edges between that have room. */
function chooseLabels(edges, toShare) {
  const [first, last] = [edges[0], edges.at(-1)];
  const inner = edges.slice(1, -1).reduce(
    (chosen, edge) => {
      const hasRoom =
        toShare(edge) - toShare(chosen.at(-1)) >= MIN_LABEL_DISTANCE &&
        1 - toShare(edge) >= MIN_LABEL_DISTANCE;
      return hasRoom ? [...chosen, edge] : chosen;
    },
    [first],
  );
  return [...inner, last];
}

/** Moves a label so that it does not stand out at the ends. */
const labelShift = (share) => `translateX(-${share * 100}%)`;

/**
 * Bar of a stretch: green where the layer below is approved, red where it is missing.
 * @param {{
 *   range: { from: number, to: number },
 *   missing: Array<{ from: number, to: number }>,
 *   layer: string,
 * }} props layer is the code of the layer below
 */
export default function MiniStrip({ range, missing, layer }) {
  const length = range.to - range.from;
  const toShare = (metres) => (metres - range.from) / length;
  const toPiece = (status) => (piece) => ({ ...piece, status });
  const pieces = [
    ...subtract([range], missing).map(toPiece('approved')),
    ...missing.map(toPiece('missing')),
  ].sort((a, b) => a.from - b.from);

  const edges = [range.from, ...missing.flatMap(({ from, to }) => [from, to]), range.to];
  const sortedEdges = [...new Set(edges)].sort((a, b) => a - b);
  const label = `${layer} on ${formatRange(range)}: not approved on ${missing.map(formatRange).join(', ')}`;

  return (
    <figure className="mt-3">
      <svg
        role="img"
        aria-label={label}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio="none"
        className="h-6 w-full overflow-hidden rounded"
      >
        {pieces.map(({ from, to, status }) => (
          <rect
            key={from}
            data-status={status}
            x={toShare(from) * WIDTH}
            width={((to - from) / length) * WIDTH}
            height={HEIGHT}
            className={status === 'missing' ? 'fill-status-rejected' : 'fill-status-approved'}
          >
            <title>{`${formatRange({ from, to })}: ${layer} ${status === 'missing' ? 'not approved' : 'approved'}`}</title>
          </rect>
        ))}
      </svg>
      <div className="relative mt-1 h-4 text-xs text-slate-600">
        {chooseLabels(sortedEdges, toShare).map((edge) => (
          <span
            key={edge}
            className="absolute whitespace-nowrap"
            style={{ left: `${toShare(edge) * 100}%`, transform: labelShift(toShare(edge)) }}
          >
            {formatChainage(edge)}
          </span>
        ))}
      </div>
      <figcaption className="mt-1 flex gap-4 text-xs text-slate-600">
        <span className="flex items-center gap-1">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-status-approved" />
          {layer} approved
        </span>
        <span className="flex items-center gap-1">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm bg-status-rejected" />
          {layer} missing
        </span>
      </figcaption>
    </figure>
  );
}
