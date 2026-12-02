import { Link } from 'react-router-dom';
import Alert from '../ui/Alert.jsx';

/** Links to RFIs, one per line, with their stretch. */
function RfiLinks({ rfis }) {
  return (
    <ul className="mt-1 space-y-1">
      {rfis.map((rfi) => (
        <li key={rfi.id}>
          <Link to={`/rfis/${rfi.id}`} className="font-semibold underline">
            {rfi.displayNo}
          </Link>{' '}
          {rfi.chFromLabel} – {rfi.chToLabel}
        </li>
      ))}
    </ul>
  );
}

/**
 * Variant B: what a revoke did — the part still approved and the RFIs above that are now at risk.
 * @param {{ result: { revoked: object, approved: object[], atRisk: object[] } }} props
 */
export default function RevokeResult({ result }) {
  const { revoked, approved, atRisk } = result;
  return (
    <Alert
      kind="warning"
      title={`${revoked.chFromLabel} – ${revoked.chToLabel} of ${revoked.displayNo} revoked`}
    >
      {approved.length > 0 && (
        <>
          <p>Still approved:</p>
          <RfiLinks rfis={approved} />
        </>
      )}
      <p className={approved.length > 0 ? 'mt-2' : undefined}>
        {atRisk.length > 0 ? 'Now at risk:' : 'No work of the layers above is at risk.'}
      </p>
      {atRisk.length > 0 && <RfiLinks rfis={atRisk} />}
    </Alert>
  );
}
