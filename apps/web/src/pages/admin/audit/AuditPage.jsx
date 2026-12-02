import { RFI_STATUS } from '@rfi/shared';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAdminList } from '../../../api/hooks/useAdmin.js';
import Badge from '../../../components/ui/Badge.jsx';
import DataTable from '../../../components/ui/DataTable.jsx';
import EmptyState from '../../../components/ui/EmptyState.jsx';
import ErrorBanner from '../../../components/ui/ErrorBanner.jsx';
import Field from '../../../components/ui/Field.jsx';
import { Input, Select } from '../../../components/ui/inputs.jsx';
import PageHeader from '../../../components/ui/PageHeader.jsx';
import Pagination from '../../../components/ui/Pagination.jsx';
import StatusChip from '../../../components/ui/StatusChip.jsx';
import { formatDateTimeIST } from '../../../lib/format.js';
import { AUDIT_ACTIONS, AUDIT_ENTITIES, compactValue } from './auditValue.js';
import DemoReset from './DemoReset.jsx';

const PAGE_SIZE = 25;
const NO_ITEMS = [];
const EMPTY_FILTERS = { entity: '', entityId: '', actorId: '', action: '', from: '', to: '' };
const isStatus = (value) => Object.values(RFI_STATUS).includes(value);

function Value({ value }) {
  if (isStatus(value)) return <StatusChip status={value} />;
  const { text, full } = compactValue(value);
  return (
    <code title={full} className="break-all text-xs">
      {text}
    </code>
  );
}

/** Old -> new value; a status change shows status chips. */
function Change({ entry }) {
  if (entry.oldValue === null && entry.newValue === null) return '–';
  return (
    <span className="flex flex-wrap items-center gap-1">
      <Value value={entry.oldValue} /> → <Value value={entry.newValue} />
    </span>
  );
}

const COLUMNS = [
  {
    key: 'at',
    header: 'Time (IST)',
    render: (entry) => <span className="whitespace-nowrap">{formatDateTimeIST(entry.at)}</span>,
  },
  { key: 'actor', header: 'Actor', render: (entry) => entry.actor?.name ?? 'System' },
  {
    key: 'entity',
    header: 'Record',
    render: (entry) =>
      entry.entity === 'rfi' ? (
        <Link to={`/rfis/${entry.entityId}`} className="whitespace-nowrap text-brand-700 underline">
          RFI {entry.entityId}
        </Link>
      ) : (
        <span className="whitespace-nowrap">
          {entry.entity} {entry.entityId}
        </span>
      ),
  },
  { key: 'action', header: 'Action', render: (entry) => <Badge>{entry.action}</Badge> },
  { key: 'field', header: 'Field', render: (entry) => entry.field ?? '–' },
  { key: 'change', header: 'Old → new', render: (entry) => <Change entry={entry} /> },
];

function Filters({ filters, onChange }) {
  const users = useAdminList('users').data?.items ?? NO_ITEMS;
  const select = (label, name, options) => (
    <Field label={label}>
      {(props) => (
        <Select
          {...props}
          value={filters[name]}
          onChange={(e) => onChange({ [name]: e.target.value })}
        >
          {options.map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
  const input = (label, name, type = 'text') => (
    <Field label={label}>
      {(props) => (
        <Input
          {...props}
          type={type}
          value={filters[name]}
          onChange={(e) => onChange({ [name]: e.target.value })}
        />
      )}
    </Field>
  );
  return (
    <section
      aria-label="Filters"
      className="mb-6 grid gap-4 rounded-lg border border-slate-200 bg-white p-4 md:grid-cols-3 xl:grid-cols-6"
    >
      {select('Record', 'entity', [['', 'All records'], ...AUDIT_ENTITIES.map((e) => [e, e])])}
      {input('Record id', 'entityId')}
      {select('Actor', 'actorId', [['', 'Everyone'], ...users.map((u) => [String(u.id), u.name])])}
      {select('Action', 'action', [['', 'All actions'], ...AUDIT_ACTIONS.map((a) => [a, a])])}
      {input('From (IST)', 'from', 'date')}
      {input('To (IST)', 'to', 'date')}
    </section>
  );
}

/** Everything that was changed, by whom and when, newest first. */
export default function AuditPage() {
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const audit = useAdminList('audit', { ...filters, page, pageSize: PAGE_SIZE });

  return (
    <>
      <PageHeader title="Audit log" subtitle="Append-only: nobody can change or delete an entry." />
      <Filters
        filters={filters}
        onChange={(changes) => {
          setFilters({ ...filters, ...changes });
          setPage(1);
        }}
      />
      <ErrorBanner error={audit.error} />
      <DataTable
        caption="Audit log"
        columns={COLUMNS}
        rows={audit.data?.items ?? NO_ITEMS}
        loading={audit.isPending}
        empty={<EmptyState icon="history" title="No entries match the filters" />}
      />
      <Pagination
        page={page}
        pageSize={PAGE_SIZE}
        total={audit.data?.total ?? 0}
        onChange={setPage}
      />
      <DemoReset />
    </>
  );
}
