import clsx from 'clsx';
import { Link, useNavigate } from 'react-router-dom';
import { useStuck } from '../../api/hooks/useStuck.js';
import { focusParam } from '../../components/strip/stripFocus.js';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import DataTable from '../../components/ui/DataTable.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import ErrorBanner from '../../components/ui/ErrorBanner.jsx';
import Icon from '../../components/ui/Icon.jsx';
import LayerBadge from '../../components/ui/LayerBadge.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import StatusChip from '../../components/ui/StatusChip.jsx';
import { downloadCsv, toCsv } from '../../lib/csv.js';
import { formatDateIST } from '../../lib/format.js';
import { usePackage } from '../../packages/PackageContext.js';

const LONG_IDLE_DAYS = 60;
const IDLE_WARNING_DAYS = 30;

/** Days idle in red after 60 days and amber after 30, with the number as text. */
function DaysIdle({ days }) {
  const tone =
    (days > LONG_IDLE_DAYS && 'bg-status-rejected/10 text-red-800') ||
    (days > IDLE_WARNING_DAYS && 'bg-status-inspection/15 text-amber-900') ||
    'bg-slate-100 text-slate-700';
  return (
    <span
      className={clsx(
        'inline-block rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums',
        tone,
      )}
    >
      {days} days
    </span>
  );
}

const stretch = (row) => `${row.fromLabel} – ${row.toLabel}`;

const IDLE_COLUMNS = [
  {
    key: 'layer',
    header: 'Layer → next',
    render: (row) => (
      <span className="flex items-center gap-1 whitespace-nowrap">
        <LayerBadge layer={row.layer} /> → <LayerBadge layer={row.nextLayer} />
      </span>
    ),
  },
  {
    key: 'stretch',
    header: 'Stretch',
    render: (row) => <span className="whitespace-nowrap">{stretch(row)}</span>,
  },
  { key: 'length', header: 'Length', align: 'right', render: (row) => `${row.to - row.from} m` },
  { key: 'approvedOn', header: 'Approved on', render: (row) => formatDateIST(row.approvedOn) },
  { key: 'daysIdle', header: 'Days idle', render: (row) => <DaysIdle days={row.daysIdle} /> },
];

const WAITING_COLUMNS = [
  {
    key: 'rfi',
    header: 'RFI no',
    render: (row) => (
      <Link
        to={`/rfis/${row.id}`}
        className="whitespace-nowrap font-semibold text-brand-700 underline"
      >
        {row.displayNo}
      </Link>
    ),
  },
  { key: 'layer', header: 'Layer', render: (row) => <LayerBadge layer={row.layer} /> },
  {
    key: 'stretch',
    header: 'Stretch',
    render: (row) => <span className="whitespace-nowrap">{stretch(row)}</span>,
  },
  { key: 'status', header: 'Status', render: (row) => <StatusChip status={row.status} /> },
  { key: 'engineer', header: 'Engineer', render: (row) => row.assignedEngineer?.name ?? '–' },
  { key: 'hours', header: 'Waiting', align: 'right', render: (row) => `${row.hoursWaiting} h` },
];

const IDLE_CSV = [
  { header: 'layer', value: (row) => row.layer.code },
  { header: 'next_layer', value: (row) => row.nextLayer.code },
  { header: 'from', value: (row) => row.fromLabel },
  { header: 'to', value: (row) => row.toLabel },
  { header: 'length_m', value: (row) => row.to - row.from },
  { header: 'approved_on', value: (row) => formatDateIST(row.approvedOn) },
  { header: 'days_idle', value: (row) => row.daysIdle },
];

const WAITING_CSV = [
  { header: 'rfi_no', value: (row) => row.displayNo },
  { header: 'layer', value: (row) => row.layer.code },
  { header: 'from', value: (row) => row.fromLabel },
  { header: 'to', value: (row) => row.toLabel },
  { header: 'status', value: (row) => row.status },
  { header: 'engineer', value: (row) => row.assignedEngineer?.name ?? '' },
  { header: 'hours_waiting', value: (row) => row.hoursWaiting },
];

function ExportButton({ name, columns, rows }) {
  return (
    <Button
      variant="secondary"
      size="sm"
      disabled={rows.length === 0}
      onClick={() => downloadCsv(name, toCsv(columns, rows))}
    >
      <Icon name="file" className="h-4 w-4" />
      Export CSV
    </Button>
  );
}

/** Idle stretches and RFIs that wait too long, with the rules used. */
export default function StuckPage() {
  const { selected: pkg, isLoading } = usePackage();
  const { data, error, isPending } = useStuck(pkg?.id);
  const navigate = useNavigate();

  if (!isLoading && !pkg) {
    return (
      <>
        <PageHeader title="Stuck stretches" />
        <EmptyState title="You are not assigned to a package" />
      </>
    );
  }

  const idle = data?.idle ?? [];
  const waiting = data?.waiting ?? [];
  const openOnStrip = (row) => {
    const focus = focusParam({ layer: row.layer.code, from: row.from, to: row.to });
    navigate(`/strip?${new URLSearchParams({ pkg: pkg.code, focus })}`);
  };
  const fileName = (kind) => `${pkg.code}-${kind}.csv`;

  return (
    <>
      <PageHeader
        title="Stuck stretches"
        subtitle={
          data &&
          `Idle = approved more than ${data.idleDays} days ago with no RFI of the next layer. ` +
            `Waiting = submitted more than ${data.waitingHours} h ago and not inspected yet.`
        }
      />
      <ErrorBanner error={error} />
      <div className="space-y-6">
        <Card
          title={`Idle stretches (${idle.length})`}
          actions={data && <ExportButton name={fileName('idle')} columns={IDLE_CSV} rows={idle} />}
        >
          <DataTable
            caption="Idle stretches"
            columns={IDLE_COLUMNS}
            rows={idle}
            rowKey={(row) => `${row.layer.code} ${row.from}`}
            onRowClick={openOnStrip}
            loading={isPending}
            empty={<EmptyState icon="check" title="No idle stretches" />}
          />
        </Card>
        <Card
          title={`Waiting for inspection over ${data?.waitingHours ?? 48} h (${waiting.length})`}
          actions={
            data && <ExportButton name={fileName('waiting')} columns={WAITING_CSV} rows={waiting} />
          }
        >
          <DataTable
            caption="RFIs waiting for inspection"
            columns={WAITING_COLUMNS}
            rows={waiting}
            loading={isPending}
            empty={<EmptyState icon="check" title="Nothing waits too long" />}
          />
        </Card>
      </div>
    </>
  );
}
