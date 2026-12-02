import AtRiskBadge from '../../../components/ui/AtRiskBadge.jsx';
import Badge from '../../../components/ui/Badge.jsx';
import LayerBadge from '../../../components/ui/LayerBadge.jsx';
import StatusChip from '../../../components/ui/StatusChip.jsx';
import { formatAge, formatDateIST } from '../../../lib/format.js';
import { isOpen } from '../../../lib/rfiStatus.js';

const NONE = '–';

/** Columns of the RFI list. Keys of sortable columns are the sort names of the API. */
export const RFI_COLUMNS = [
  {
    key: 'rfi_no',
    header: 'RFI no',
    sortable: true,
    render: (rfi) => (
      <span className="flex flex-wrap items-center gap-2 whitespace-nowrap font-bold">
        {rfi.displayNo}
        {rfi.actionNeeded && <Badge tone="danger">Action needed</Badge>}
        <AtRiskBadge rfi={rfi} />
      </span>
    ),
  },
  { key: 'layer', header: 'Layer', render: (rfi) => <LayerBadge layer={rfi.layer} /> },
  {
    key: 'ch_from',
    header: 'Chainage',
    sortable: true,
    render: (rfi) => (
      <span className="whitespace-nowrap">
        {rfi.chFromLabel} – {rfi.chToLabel}
      </span>
    ),
  },
  { key: 'length', header: 'Length', align: 'right', render: (rfi) => `${rfi.lengthM} m` },
  {
    key: 'status',
    header: 'Status',
    sortable: true,
    render: (rfi) => <StatusChip status={rfi.status} />,
  },
  {
    key: 'submitted_at',
    header: 'Submitted',
    sortable: true,
    render: (rfi) => (
      <span className="whitespace-nowrap">
        {rfi.submittedAt ? formatDateIST(rfi.submittedAt) : NONE}
      </span>
    ),
  },
  {
    key: 'engineer',
    header: 'Engineer',
    render: (rfi) => rfi.assignedEngineer?.name ?? NONE,
  },
  {
    key: 'age',
    header: 'Age',
    render: (rfi) => (
      <span className="whitespace-nowrap">
        {isOpen(rfi.status) && rfi.submittedAt ? formatAge(rfi.submittedAt) : NONE}
      </span>
    ),
  },
];
