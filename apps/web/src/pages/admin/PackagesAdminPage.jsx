import { useState } from 'react';
import { sendAdmin, useAdminList, useAdminMutation } from '../../api/hooks/useAdmin.js';
import ChainageRangeInput from '../../components/chainage/ChainageRangeInput.jsx';
import Button from '../../components/ui/Button.jsx';
import DataTable from '../../components/ui/DataTable.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import ErrorBanner from '../../components/ui/ErrorBanner.jsx';
import Field from '../../components/ui/Field.jsx';
import FormDialog from '../../components/ui/FormDialog.jsx';
import Icon from '../../components/ui/Icon.jsx';
import { Input, Select } from '../../components/ui/inputs.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import { useToast } from '../../components/ui/ToastContext.js';
import { formatChainage } from '../../lib/chainage.js';
import { formatKm } from '../../lib/format.js';

const NO_ITEMS = [];
const EMPTY = { code: '', name: '', contractorCompanyId: '', startCh: null, endCh: null };

const toForm = (pkg) => ({
  code: pkg.code,
  name: pkg.name,
  contractorCompanyId: String(pkg.contractorCompany.id),
  startCh: pkg.startCh,
  endCh: pkg.endCh,
});

const toBody = ({ code, name, contractorCompanyId, startCh, endCh }) => ({
  code: code.trim().toUpperCase(),
  name,
  contractorCompanyId: Number(contractorCompanyId),
  startCh: startCh === null ? '' : formatChainage(startCh),
  endCh: endCh === null ? '' : formatChainage(endCh),
});

/** Only the fields that changed: code and contractor are fixed once a package has RFIs. */
function changedBody(form, pkg) {
  const before = toBody(toForm(pkg));
  return Object.fromEntries(
    Object.entries(toBody(form)).filter(([key, value]) => value !== before[key]),
  );
}

/**
 * Creates a package or changes one. The API refuses bounds that would leave RFIs outside.
 * @param {{ pkg: object | null, onClose: () => void, run: Function }} props pkg null for a new one
 */
function PackageDialog({ pkg, onClose, run }) {
  const [form, setForm] = useState(() => (pkg ? toForm(pkg) : EMPTY));
  const companies = useAdminList('companies').data?.items ?? NO_ITEMS;
  const contractors = companies.filter(({ type }) => type === 'CONTRACTOR');
  const change = (changes) => setForm({ ...form, ...changes });
  const toast = useToast();

  const handleSubmit = () => {
    const body = pkg ? changedBody(form, pkg) : toBody(form);
    if (pkg && Object.keys(body).length === 0) {
      onClose();
      return undefined;
    }
    const request = pkg
      ? () => sendAdmin('PUT', `packages/${pkg.id}`, body)
      : () => sendAdmin('POST', 'packages', body);
    return run(request).then((saved) => {
      toast.success(`${saved.code} saved`);
      onClose();
    });
  };

  return (
    <FormDialog
      title={pkg ? `Edit ${pkg.code}` : 'New package'}
      submitLabel="Save package"
      onSubmit={handleSubmit}
      onClose={onClose}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Code" required hint="Like PKG-3; fixed once the package has RFIs">
          {(props) => (
            <Input
              {...props}
              value={form.code}
              onChange={(e) => change({ code: e.target.value })}
            />
          )}
        </Field>
        <Field label="Name" required>
          {(props) => (
            <Input
              {...props}
              value={form.name}
              onChange={(e) => change({ name: e.target.value })}
            />
          )}
        </Field>
      </div>
      <Field label="Contractor" required>
        {(props) => (
          <Select
            {...props}
            value={form.contractorCompanyId}
            onChange={(e) => change({ contractorCompanyId: e.target.value })}
          >
            <option value="">Choose a contractor</option>
            {contractors.map((company) => (
              <option key={company.id} value={company.id}>
                {company.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <ChainageRangeInput
        label="Bounds"
        required
        value={{ from: form.startCh, to: form.endCh }}
        onChange={({ from, to }) => change({ startCh: from, endCh: to })}
      />
    </FormDialog>
  );
}

const COLUMNS = [
  {
    key: 'code',
    header: 'Code',
    render: (pkg) => <span className="whitespace-nowrap font-semibold">{pkg.code}</span>,
  },
  { key: 'name', header: 'Name' },
  { key: 'contractor', header: 'Contractor', render: (pkg) => pkg.contractorCompany.name },
  {
    key: 'bounds',
    header: 'Chainage',
    render: (pkg) => (
      <span className="whitespace-nowrap">
        {pkg.startChLabel} – {pkg.endChLabel}
      </span>
    ),
  },
  {
    key: 'length',
    header: 'Length',
    align: 'right',
    render: (pkg) => <span className="whitespace-nowrap">{formatKm(pkg.lengthM)}</span>,
  },
];

/** Packages with their bounds and contractor. */
export default function PackagesAdminPage() {
  const packages = useAdminList('packages');
  const change = useAdminMutation((request) => request());
  const [editing, setEditing] = useState(undefined);
  const columns = [
    ...COLUMNS,
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (pkg) => (
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Edit ${pkg.code}`}
          onClick={() => setEditing(pkg)}
        >
          Edit
        </Button>
      ),
    },
  ];
  return (
    <>
      <PageHeader
        title="Packages"
        actions={
          <Button onClick={() => setEditing(null)}>
            <Icon name="plus" />
            New package
          </Button>
        }
      />
      <ErrorBanner error={packages.error} />
      <DataTable
        caption="Packages"
        columns={columns}
        rows={packages.data?.items ?? NO_ITEMS}
        loading={packages.isPending}
        empty={<EmptyState icon="box" title="No packages yet" />}
      />
      {editing !== undefined && (
        <PackageDialog
          pkg={editing}
          run={(request) => change.mutateAsync(request)}
          onClose={() => setEditing(undefined)}
        />
      )}
    </>
  );
}
