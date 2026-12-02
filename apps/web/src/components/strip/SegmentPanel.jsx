import { STRIP_STATUS } from '@rfi/shared';
import clsx from 'clsx';
import { useEffect, useId, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useStripRfis } from '../../api/hooks/useStrip.js';
import { formatChainage } from '../../lib/chainage.js';
import { formatDateIST } from '../../lib/format.js';
import ButtonLink from '../ui/ButtonLink.jsx';
import ErrorBanner from '../ui/ErrorBanner.jsx';
import Icon from '../ui/Icon.jsx';
import Spinner from '../ui/Spinner.jsx';
import StatusChip from '../ui/StatusChip.jsx';
import { styleOf } from './stripStatus.js';

const range = ({ from, to }) => `${formatChainage(from)} – ${formatChainage(to)}`;

/** Status of the strip as a chip, in its own colours. */
export function StripStatusChip({ status }) {
  const { label, chip } = styleOf(status);
  return (
    <span className={clsx('rounded-full px-2.5 py-0.5 text-xs font-medium', chip)}>{label}</span>
  );
}

/**
 * Parts of a stretch where the layer below is approved; the bottom layer needs none.
 * @returns {{ below: string | null, parts: Array<{ from: number, to: number }> }}
 */
export function approvedBelow(layers, layerCode, stretch) {
  const index = layers.findIndex(({ layer }) => layer.code === layerCode);
  if (index <= 0) return { below: null, parts: [stretch] };
  const below = layers[index - 1];
  const parts = below.segments
    .filter(({ status }) => status === STRIP_STATUS.APPROVED)
    .map(({ from, to }) => ({ from: Math.max(from, stretch.from), to: Math.min(to, stretch.to) }))
    .filter(({ from, to }) => from < to);
  return { below: below.layer.code, parts };
}

/** Address of the new-RFI form, filled with a layer and stretch. */
function newRfiPath(pkg, layer, { from, to }) {
  const query = new URLSearchParams({
    pkg: pkg.code,
    layer,
    from: formatChainage(from),
    to: formatChainage(to),
  });
  return `/rfis/new?${query}`;
}

/** Where the next layer could start, and for contractors a link to raise it. */
function NotStarted({ pkg, layers, layerCode, segment, canRaise }) {
  const { below, parts } = approvedBelow(layers, layerCode, segment);
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold">Ready to build?</h3>
      {below === null && <p className="text-sm">{layerCode} is the bottom layer.</p>}
      {below !== null && parts.length === 0 && (
        <p className="text-sm">{below} is not approved anywhere on this stretch yet.</p>
      )}
      {below !== null && parts.length > 0 && <p className="text-sm">{below} is approved on:</p>}
      <ul className="space-y-2">
        {parts.map((part) => (
          <li key={part.from} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="tabular-nums">{range(part)}</span>
            {canRaise && (
              <ButtonLink size="sm" to={newRfiPath(pkg, layerCode, part)}>
                Raise RFI here
              </ButtonLink>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function RfiList({ pkg, layerCode, segment }) {
  const { data: rfis, error, isPending } = useStripRfis(pkg.id, { layer: layerCode, ...segment });
  if (isPending) return <Spinner />;
  if (error) return <ErrorBanner error={error} />;
  if (rfis.length === 0) return <p className="text-sm text-slate-500">No RFIs on this stretch.</p>;
  return (
    <ul aria-label="RFIs" className="divide-y divide-slate-100">
      {rfis.map((rfi) => (
        <li key={rfi.id} className="space-y-1 py-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link to={`/rfis/${rfi.id}`} className="font-semibold text-brand-700 underline">
              {rfi.displayNo}
            </Link>
            <StatusChip status={rfi.status} />
          </div>
          <p className="tabular-nums text-slate-700">
            {rfi.chFromLabel} – {rfi.chToLabel}
          </p>
          <p className="text-slate-500">
            Decided {rfi.decidedAt ? formatDateIST(rfi.decidedAt) : '–'} · Engineer{' '}
            {rfi.assignedEngineer?.name ?? '–'}
          </p>
        </li>
      ))}
    </ul>
  );
}

/**
 * Drawer on the right with the RFIs of one segment. Esc or the close button closes it.
 * @param {{
 *   pkg: { id: number, code: string },
 *   layers: object[],
 *   layerCode: string,
 *   segment: { from: number, to: number, status: string },
 *   canRaise: boolean,
 *   onClose: () => void,
 * }} props layers of the strip in build order; canRaise shows "Raise RFI here"
 */
export default function SegmentPanel({ pkg, layers, layerCode, segment, canRaise, onClose }) {
  const titleId = useId();
  const headingRef = useRef(null);

  useEffect(() => {
    headingRef.current.focus();
  }, [layerCode, segment]);

  return (
    <aside
      role="dialog"
      aria-labelledby={titleId}
      onKeyDown={(event) => event.key === 'Escape' && onClose()}
      className="fixed inset-y-0 right-0 z-30 flex w-full max-w-sm flex-col border-l border-slate-200 bg-white shadow-xl"
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 p-4">
        <div className="space-y-2">
          <h2 id={titleId} ref={headingRef} tabIndex={-1} className="font-semibold outline-none">
            {layerCode} · {range(segment)}
          </h2>
          <p className="flex items-center gap-2 text-sm text-slate-600">
            <StripStatusChip status={segment.status} />
            {segment.to - segment.from} m
          </p>
        </div>
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="rounded p-1 text-slate-500 hover:bg-slate-100"
        >
          <Icon name="close" />
        </button>
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        {segment.status === STRIP_STATUS.NOT_STARTED && (
          <NotStarted
            pkg={pkg}
            layers={layers}
            layerCode={layerCode}
            segment={segment}
            canRaise={canRaise}
          />
        )}
        <section>
          <h3 className="mb-1 text-sm font-semibold">RFIs on this stretch</h3>
          <RfiList pkg={pkg} layerCode={layerCode} segment={segment} />
        </section>
      </div>
    </aside>
  );
}
