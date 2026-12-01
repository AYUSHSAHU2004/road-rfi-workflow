import { ROLES } from '@rfi/shared';
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useRfiList } from '../../../api/hooks/useRfis.js';
import { useAuth } from '../../../auth/AuthContext.js';
import Button from '../../../components/ui/Button.jsx';
import ButtonLink from '../../../components/ui/ButtonLink.jsx';
import DataTable from '../../../components/ui/DataTable.jsx';
import EmptyState from '../../../components/ui/EmptyState.jsx';
import ErrorBanner from '../../../components/ui/ErrorBanner.jsx';
import Icon from '../../../components/ui/Icon.jsx';
import PageHeader from '../../../components/ui/PageHeader.jsx';
import Pagination from '../../../components/ui/Pagination.jsx';
import { usePackage } from '../../../packages/PackageContext.js';
import { RFI_COLUMNS } from './rfiColumns.jsx';
import RfiFilters from './RfiFilters.jsx';
import { hasFilters, toListQuery, useRfiFilters } from './useRfiFilters.js';

const PAGE_SIZE = 20;
const NO_ROWS = [];

function NewRfiLink() {
  return (
    <ButtonLink to="/rfis/new">
      <Icon name="plus" />
      New RFI
    </ButtonLink>
  );
}

/** What to show instead of an empty table. */
function NoRfis({ isFiltered, isContractor, onClear }) {
  if (isFiltered) {
    return (
      <EmptyState
        icon="search"
        title="No RFIs match the filters"
        action={
          <Button variant="secondary" onClick={onClear}>
            Clear filters
          </Button>
        }
      />
    );
  }
  if (!isContractor) return <EmptyState title="No RFIs yet" />;
  return (
    <EmptyState
      title="No RFIs yet — raise your first inspection request."
      action={<NewRfiLink />}
    />
  );
}

/** RFIs of the selected package: "My RFIs" for contractors, "All RFIs" for everyone else. */
export default function RfiListPage() {
  const { hasRole } = useAuth();
  const { selected, isLoading } = usePackage();
  const { filters, change, clear, arrivalKey } = useRfiFilters();
  const navigate = useNavigate();

  const query = toListQuery(filters, selected?.id);
  const { data, error, isPending } = useRfiList(query, { enabled: selected !== null });
  const isContractor = hasRole(ROLES.CONTRACTOR);
  const isWaiting = isLoading || (selected !== null && isPending);
  const isBehindLastPage = filters.page > 1 && data?.items.length === 0;

  // For example after changing to a package with fewer RFIs.
  useEffect(() => {
    if (isBehindLastPage) change({ page: 1 });
  }, [isBehindLastPage, change]);

  return (
    <>
      <PageHeader
        title={isContractor ? 'My RFIs' : 'All RFIs'}
        subtitle={selected && `${selected.code} – ${selected.name}`}
        actions={isContractor && <NewRfiLink />}
      />
      <RfiFilters key={arrivalKey} filters={filters} onChange={change} onClear={clear} />
      {error ? (
        <ErrorBanner error={error} />
      ) : (
        <DataTable
          caption="RFIs"
          columns={RFI_COLUMNS}
          rows={data?.items ?? NO_ROWS}
          sort={filters.sort}
          onSort={(sort) => change({ sort })}
          onRowClick={(rfi) => navigate(`/rfis/${rfi.id}`)}
          loading={isWaiting || isBehindLastPage}
          empty={
            <NoRfis isFiltered={hasFilters(filters)} isContractor={isContractor} onClear={clear} />
          }
        />
      )}
      <Pagination
        page={filters.page}
        pageSize={PAGE_SIZE}
        total={data?.total ?? 0}
        onChange={(page) => change({ page })}
      />
    </>
  );
}
