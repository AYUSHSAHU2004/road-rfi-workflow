import AtRiskBadge from '../../components/ui/AtRiskBadge.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Button from '../../components/ui/Button.jsx';
import LayerBadge from '../../components/ui/LayerBadge.jsx';
import { formatAge, formatDateIST, formatDateTimeIST } from '../../lib/format.js';

/** Red line on the left of a row that waits too long. */
export const OVERDUE_ROW =
  '[&>td:first-child]:border-l-4 [&>td:first-child]:border-l-status-rejected';

/**
 * Columns of a tab of the inspection queue.
 * @param {{
 *   contractor?: string,
 *   showVisit: boolean,
 *   action: { key: string, label: string },
 *   onAction: (action: string, rfi: object) => void,
 * }} options contractor is the company of the package
 */
export function queueColumns({ contractor, showVisit, action, onAction }) {
  const columns = [
    {
      key: 'rfi_no',
      header: 'RFI no',
      render: (rfi) => (
        <span className="flex flex-wrap items-center gap-2 whitespace-nowrap font-bold">
          {rfi.displayNo}
          {rfi.overdue && <Badge tone="danger">Overdue</Badge>}
          <AtRiskBadge rfi={rfi} />
        </span>
      ),
    },
    { key: 'layer', header: 'Layer', render: (rfi) => <LayerBadge layer={rfi.layer} /> },
    {
      key: 'chainage',
      header: 'Chainage',
      render: (rfi) => (
        <span className="whitespace-nowrap">
          {rfi.chFromLabel} – {rfi.chToLabel}
        </span>
      ),
    },
    {
      key: 'contractor',
      header: 'Contractor',
      render: (rfi) => (
        <>
          {contractor && <span className="block">{contractor}</span>}
          <span className="text-slate-500">{rfi.raisedBy.name}</span>
        </>
      ),
    },
    {
      key: 'submitted',
      header: 'Submitted',
      render: (rfi) => <span className="whitespace-nowrap">{formatDateIST(rfi.submittedAt)}</span>,
    },
    {
      key: 'waiting',
      header: 'Waiting',
      render: (rfi) => <span className="whitespace-nowrap">{formatAge(rfi.submittedAt)}</span>,
    },
  ];
  if (showVisit) {
    columns.push({
      key: 'visit',
      header: 'Site visit',
      render: (rfi) => (
        <span className="whitespace-nowrap">{formatDateTimeIST(rfi.scheduledAt)}</span>
      ),
    });
  }
  columns.push({
    key: 'action',
    header: 'Action',
    align: 'right',
    render: (rfi) => (
      <Button
        size="sm"
        aria-label={`${action.label} ${rfi.displayNo}`}
        onClick={(event) => {
          event.stopPropagation();
          onAction(action.key, rfi);
        }}
      >
        {action.label}
      </Button>
    ),
  });
  return columns;
}
