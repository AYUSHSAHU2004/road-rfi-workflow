import { toDateIST } from '@rfi/shared';
import { useQueries } from '@tanstack/react-query';
import clsx from 'clsx';
import { useId } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { rfiListQuery } from '../../api/hooks/useRfis.js';
import { useEngineerActions } from '../../components/rfi/useEngineerActions.jsx';
import DataTable from '../../components/ui/DataTable.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import ErrorBanner from '../../components/ui/ErrorBanner.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import { usePackage } from '../../packages/PackageContext.js';
import { OVERDUE_ROW, queueColumns } from './queueColumns.jsx';

const PAGE_SIZE = 50;

/** Tabs of the queue: what the API is asked, and the action of each row. */
const TABS = [
  {
    key: 'schedule',
    label: 'To schedule',
    filter: { status: 'SUBMITTED' },
    action: { key: 'schedule', label: 'Schedule' },
    empty: 'Nothing to schedule',
  },
  {
    key: 'scheduled',
    label: 'Scheduled',
    filter: { status: 'SCHEDULED', assignedTo: 'me' },
    action: { key: 'inspect', label: 'Inspect' },
    empty: 'No site visits planned',
  },
  {
    key: 'decide',
    label: 'To decide',
    filter: { status: 'INSPECTED', assignedTo: 'me' },
    action: { key: 'decide', label: 'Decide' },
    empty: 'Nothing to decide',
  },
];

/** Parts of the "Scheduled" tab, by the IST day of the visit. */
const VISIT_GROUPS = [
  { key: 'overdue', title: 'Overdue', isIn: (day, today) => day < today },
  { key: 'today', title: 'Today', isIn: (day, today) => day === today },
  { key: 'upcoming', title: 'Upcoming', isIn: (day, today) => day > today },
];

const readPage = (text) => (/^[1-9]\d{0,5}$/.test(text ?? '') ? Number(text) : 1);
const rowClassName = (rfi) => (rfi.overdue ? OVERDUE_ROW : undefined);

/** One table, or the parts by day of the visit for the "Scheduled" tab. */
function TabContent({ tab, rows, columns, onRowClick }) {
  const table = (caption, items) => (
    <DataTable
      caption={caption}
      columns={columns}
      rows={items}
      rowClassName={rowClassName}
      onRowClick={onRowClick}
    />
  );
  if (rows.length === 0) return <EmptyState icon="check" title={tab.empty} />;
  if (tab.key !== 'scheduled') return table(tab.label, rows);

  const today = toDateIST(new Date());
  return VISIT_GROUPS.map(({ key, title, isIn }) => {
    const items = rows.filter((rfi) => isIn(toDateIST(rfi.scheduledAt), today));
    return (
      items.length > 0 && (
        <section key={key} className="mb-6">
          <h2 className="mb-2 font-semibold">
            {title} <span className="font-normal text-slate-500">({items.length})</span>
          </h2>
          {table(`Site visits ${title.toLowerCase()}`, items)}
        </section>
      )
    );
  });
}

function TabList({ tabs, results, current, onSelect, panelId }) {
  return (
    <div
      role="tablist"
      aria-label="Queue"
      className="mb-6 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-slate-200"
    >
      {tabs.map((tab, i) => {
        const isCurrent = tab.key === current;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={isCurrent}
            aria-controls={panelId}
            onClick={() => onSelect(tab.key)}
            className={clsx(
              '-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium',
              isCurrent
                ? 'border-brand-700 text-brand-700'
                : 'border-transparent text-slate-600 hover:text-slate-900',
            )}
          >
            {tab.label}
            <span className="rounded-full bg-slate-100 px-2 text-xs text-slate-700">
              {results[i].data?.total ?? '…'}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** The engineer's work of the selected package: to schedule, to inspect and to decide. */
export default function QueuePage() {
  const { selected, isLoading } = usePackage();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const panelId = useId();
  const actions = useEngineerActions();

  const current = TABS.find((tab) => tab.key === params.get('tab')) ?? TABS[0];
  const page = readPage(params.get('page'));
  const results = useQueries({
    queries: TABS.map((tab) => ({
      ...rfiListQuery({
        ...tab.filter,
        packageId: selected?.id,
        sort: 'overdue:desc',
        page: tab === current ? page : 1,
        pageSize: PAGE_SIZE,
      }),
      enabled: selected !== null,
    })),
  });
  const result = results[TABS.indexOf(current)];

  const change = (changes) =>
    setParams(
      (old) => {
        const next = new URLSearchParams(old);
        Object.entries(changes).forEach(([name, value]) => next.set(name, value));
        if (next.get('page') === '1') next.delete('page');
        return next;
      },
      { replace: true },
    );

  const columns = queueColumns({
    contractor: selected?.contractorCompany?.name,
    showVisit: current.key === 'scheduled',
    action: current.action,
    onAction: actions.open,
  });

  return (
    <>
      <PageHeader
        title="Inspection queue"
        subtitle={selected && `${selected.code} – ${selected.name}`}
      />
      {!isLoading && !selected && <EmptyState title="You are not assigned to a package" />}
      {selected && (
        <>
          <TabList
            tabs={TABS}
            results={results}
            current={current.key}
            onSelect={(tab) => change({ tab, page: '1' })}
            panelId={panelId}
          />
          <div className="mb-6 space-y-4 empty:hidden">{actions.notices}</div>
          <div id={panelId} role="tabpanel" aria-label={current.label}>
            {result.error && <ErrorBanner error={result.error} />}
            {result.isPending && (
              <DataTable caption={current.label} columns={columns} rows={[]} loading />
            )}
            {result.data && (
              <TabContent
                tab={current}
                rows={result.data.items}
                columns={columns}
                onRowClick={(rfi) => navigate(`/rfis/${rfi.id}`)}
              />
            )}
          </div>
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            total={result.data?.total ?? 0}
            onChange={(next) => change({ page: String(next) })}
          />
        </>
      )}
      {actions.dialog}
    </>
  );
}
