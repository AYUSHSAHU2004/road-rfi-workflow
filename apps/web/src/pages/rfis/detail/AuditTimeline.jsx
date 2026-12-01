import { useLayers } from '../../../api/hooks/useLayers.js';
import { useRfiAudit } from '../../../api/hooks/useRfis.js';
import Card from '../../../components/ui/Card.jsx';
import ErrorBanner from '../../../components/ui/ErrorBanner.jsx';
import Spinner from '../../../components/ui/Spinner.jsx';
import StatusChip from '../../../components/ui/StatusChip.jsx';
import { describeAudit } from '../../../lib/auditText.js';
import { formatDateTimeIST } from '../../../lib/format.js';
import { usePackage } from '../../../packages/PackageContext.js';

const toNames = (rows, name) => new Map(rows.map((row) => [row.id, row[name]]));

/** Names for the ids in the history, as far as the page knows them. */
function useNames(rfi, entries) {
  const { packages } = usePackage();
  const { data: layers = [] } = useLayers();
  const actors = entries.map((entry) => entry.actor);
  const people = [...actors, rfi.raisedBy, rfi.assignedEngineer, rfi.decidedBy].filter(Boolean);
  return {
    packages: toNames(packages, 'code'),
    layers: toNames(layers, 'code'),
    people: toNames(people, 'name'),
  };
}

function Entry({ entry, names }) {
  const { text, statuses, change } = describeAudit(entry, names);
  return (
    <li className="relative pb-5 pl-5 last:pb-0">
      <span
        aria-hidden="true"
        className="absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full bg-slate-400"
      />
      <p className="text-sm">
        <strong>{entry.actor?.name ?? 'System'}</strong> {text}
        {change && <> {change.label}</>}
      </p>
      {change && (
        <p className="mt-0.5 break-words text-sm text-slate-600">
          {change.from !== null && `${change.from} → `}
          {change.to}
        </p>
      )}
      {statuses && (
        <p className="mt-1 flex flex-wrap items-center gap-2">
          <StatusChip status={statuses[0]} />→
          <StatusChip status={statuses[1]} />
        </p>
      )}
      <p className="mt-0.5 text-xs text-slate-500">{formatDateTimeIST(entry.at)}</p>
    </li>
  );
}

/** Who did what and when, newest first. */
export default function AuditTimeline({ rfi }) {
  const { data: entries = [], error, isPending } = useRfiAudit(rfi.id);
  const names = useNames(rfi, entries);
  return (
    <Card title="History">
      <ErrorBanner error={error} />
      {isPending && <Spinner />}
      <ol className="border-l-2 border-slate-200">
        {entries.map((entry) => (
          <Entry key={entry.id} entry={entry} names={names} />
        ))}
      </ol>
    </Card>
  );
}
