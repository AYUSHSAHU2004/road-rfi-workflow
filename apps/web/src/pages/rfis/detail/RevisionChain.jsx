import { RFI_STATUS } from '@rfi/shared';
import clsx from 'clsx';
import { Link } from 'react-router-dom';
import Card from '../../../components/ui/Card.jsx';
import StatusChip from '../../../components/ui/StatusChip.jsx';

/** Where an RFI comes from: cut off by a partial approval, or a new try after a rejection. */
function Origin({ rfi }) {
  const wasSplit = rfi.parent.status === RFI_STATUS.PARTLY_APPROVED;
  return (
    <p className="mb-3 text-sm text-slate-700">
      {wasSplit ? 'Split from' : 'New try of'}{' '}
      <Link to={`/rfis/${rfi.parent.id}`} className="font-medium text-brand-700 underline">
        {rfi.parent.displayNo}
      </Link>
    </p>
  );
}

/** All revisions of the RFI number, the shown one highlighted. Drafts without a number have none. */
export default function RevisionChain({ rfi }) {
  if (rfi.revisionChain.length === 0) return null;
  return (
    <Card title="Revisions">
      {rfi.parent && <Origin rfi={rfi} />}
      <ol className="space-y-2">
        {rfi.revisionChain.map((revision) => {
          const isCurrent = revision.id === rfi.id;
          return (
            <li key={revision.id}>
              <Link
                to={`/rfis/${revision.id}`}
                aria-current={isCurrent ? 'true' : undefined}
                className={clsx(
                  'flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm',
                  isCurrent
                    ? 'border-brand-600 bg-brand-50 font-semibold'
                    : 'border-slate-200 hover:bg-slate-50',
                )}
              >
                <span>
                  R{revision.revision}
                  <span className="ml-2 font-normal text-slate-600">
                    {revision.chFromLabel} – {revision.chToLabel}
                  </span>
                </span>
                <StatusChip status={revision.status} />
              </Link>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
