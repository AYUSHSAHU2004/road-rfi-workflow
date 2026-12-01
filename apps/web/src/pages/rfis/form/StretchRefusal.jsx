import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import MiniStrip from '../../../components/chainage/MiniStrip.jsx';
import Alert from '../../../components/ui/Alert.jsx';
import StatusChip from '../../../components/ui/StatusChip.jsx';

/** RFIs that are in the way, as links. */
function Conflicts({ conflicts }) {
  return (
    <ul className="mt-2 space-y-1">
      {conflicts.map((rfi) => (
        <li key={rfi.id} className="flex flex-wrap items-center gap-2">
          <Link to={`/rfis/${rfi.id}`} className="font-semibold underline">
            {rfi.displayNo}
          </Link>
          {rfi.fromLabel} – {rfi.toLabel}
          <StatusChip status={rfi.status} />
        </li>
      ))}
    </ul>
  );
}

/**
 * Explains why a stretch cannot be submitted: a layer below is missing, or other RFIs are in the way.
 * @param {{
 *   error: { code: string, message: string, details: object },
 *   range: { from: number, to: number },
 * }} props
 */
export default function StretchRefusal({ error, range }) {
  const ref = useRef(null);
  const { missing, layer, conflicts } = error.details;

  useEffect(() => {
    ref.current.scrollIntoView?.({ block: 'center' });
  }, [error]);

  return (
    <div ref={ref}>
      <Alert kind="error" title="This stretch cannot be submitted">
        <p>{error.message}</p>
        {conflicts && <Conflicts conflicts={conflicts} />}
      </Alert>
      {missing && <MiniStrip range={range} missing={missing} layer={layer} />}
    </div>
  );
}
