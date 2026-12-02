import { Link } from 'react-router-dom';
import Alert from '../ui/Alert.jsx';

/**
 * Names the revisions that a partial approval created for the contractor.
 * @param {{ result: { approved: object, remainders: object[] } }} props
 */
export default function SplitResult({ result }) {
  const { approved, remainders } = result;
  return (
    <Alert
      kind="success"
      title={`${approved.chFromLabel} – ${approved.chToLabel} of ${approved.displayNo} approved`}
    >
      <p>New revisions for the contractor:</p>
      <ul className="mt-1 space-y-1">
        {remainders.map((rfi) => (
          <li key={rfi.id}>
            <Link to={`/rfis/${rfi.id}`} className="font-semibold underline">
              {rfi.displayNo}
            </Link>{' '}
            {rfi.chFromLabel} – {rfi.chToLabel}
          </li>
        ))}
      </ul>
    </Alert>
  );
}
