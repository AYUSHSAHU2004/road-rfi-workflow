import { ROLES } from '@rfi/shared';
import clsx from 'clsx';
import { useState } from 'react';
import { sendAdmin, useAdminList, useAdminMutation } from '../../../api/hooks/useAdmin.js';
import { useAuth } from '../../../auth/AuthContext.js';
import Badge from '../../../components/ui/Badge.jsx';
import Button from '../../../components/ui/Button.jsx';
import ConfirmDialog from '../../../components/ui/ConfirmDialog.jsx';
import DataTable from '../../../components/ui/DataTable.jsx';
import EmptyState from '../../../components/ui/EmptyState.jsx';
import ErrorBanner from '../../../components/ui/ErrorBanner.jsx';
import Field from '../../../components/ui/Field.jsx';
import Icon from '../../../components/ui/Icon.jsx';
import { Input, Select } from '../../../components/ui/inputs.jsx';
import PageHeader from '../../../components/ui/PageHeader.jsx';
import { useToast } from '../../../components/ui/ToastContext.js';
import { ROLE_LABELS } from '../../../lib/roles.js';
import PasswordDialog from './PasswordDialog.jsx';
import { CreateUserDialog, EditUserDialog, PackagesDialog } from './UserDialogs.jsx';

const NO_ITEMS = [];
const ACTIVE_OPTIONS = [
  ['', 'Active and inactive'],
  ['true', 'Active'],
  ['false', 'Inactive'],
];

function Filters({ filters, onChange }) {
  const companies = useAdminList('companies').data?.items ?? NO_ITEMS;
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
  return (
    <section
      aria-label="Filters"
      className="mb-6 grid gap-4 rounded-lg border border-slate-200 bg-white p-4 md:grid-cols-4"
    >
      <Field label="Search">
        {(props) => (
          <Input
            {...props}
            type="search"
            placeholder="Name or email"
            value={filters.q}
            onChange={(e) => onChange({ q: e.target.value })}
          />
        )}
      </Field>
      {select('Role', 'role', [['', 'All roles'], ...Object.entries(ROLE_LABELS)])}
      {select('Company', 'companyId', [
        ['', 'All companies'],
        ...companies.map((company) => [String(company.id), company.name]),
      ])}
      {select('Active', 'active', ACTIVE_OPTIONS)}
    </section>
  );
}

/** Switch for whether an account may log in; disabled while a change is sent. */
function ActiveSwitch({ user, isBusy, onToggle }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={user.active}
      aria-label={`${user.name} active`}
      disabled={isBusy}
      onClick={(event) => {
        event.stopPropagation();
        onToggle(user);
      }}
      className={clsx(
        'relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-60',
        user.active ? 'bg-status-approved' : 'bg-slate-300',
      )}
    >
      <span
        aria-hidden="true"
        className={clsx(
          'absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform',
          user.active ? 'translate-x-5' : 'translate-x-0.5',
        )}
      />
    </button>
  );
}

function userColumns({ selfId, isBusy, onToggle, onOpen }) {
  const action = (user, kind, label) => (
    <Button
      variant="ghost"
      size="sm"
      aria-label={`${label} ${user.name}`}
      onClick={() => onOpen(kind, user)}
    >
      {label}
    </Button>
  );
  return [
    {
      key: 'name',
      header: 'Name',
      render: (user) => (
        <span className="flex items-center gap-2 font-medium">
          {user.name}
          {user.id === selfId && <Badge tone="brand">You</Badge>}
        </span>
      ),
    },
    { key: 'email', header: 'Email' },
    { key: 'role', header: 'Role', render: (user) => ROLE_LABELS[user.role] },
    { key: 'company', header: 'Company', render: (user) => user.company.name },
    {
      key: 'packages',
      header: 'Packages',
      render: (user) =>
        user.role === ROLES.CONTRACTOR ? (
          <span className="text-slate-500">by company</span>
        ) : (
          user.packages.map(({ code }) => code).join(', ') || '–'
        ),
    },
    {
      key: 'active',
      header: 'Active',
      render: (user) =>
        user.id === selfId ? (
          <span className="text-slate-500">yes</span>
        ) : (
          <ActiveSwitch user={user} isBusy={isBusy} onToggle={onToggle} />
        ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (user) => (
        <span className="flex justify-end gap-1 whitespace-nowrap">
          {action(user, 'edit', 'Edit')}
          {user.role !== ROLES.CONTRACTOR && action(user, 'packages', 'Packages')}
          {action(user, 'reset', 'Reset password')}
        </span>
      ),
    },
  ];
}

/** Users with their roles, companies and packages; create, change, deactivate, reset passwords. */
export default function UsersPage() {
  const { user: self } = useAuth();
  const [filters, setFilters] = useState({ q: '', role: '', companyId: '', active: '' });
  const users = useAdminList('users', filters);
  const change = useAdminMutation((request) => request());
  const toast = useToast();
  const [dialog, setDialog] = useState(null);

  const run = (request) => change.mutateAsync(request);
  const close = () => setDialog(null);
  const toggle = (user) =>
    change.mutate(() => sendAdmin('PUT', `users/${user.id}`, { active: !user.active }), {
      onSuccess: () => toast.success(`${user.name} is ${user.active ? 'inactive' : 'active'} now`),
      onError: (err) => toast.error(err.message),
    });
  const resetPassword = () =>
    run(() => sendAdmin('POST', `users/${dialog.user.id}/reset-password`))
      .then(({ temporaryPassword }) =>
        setDialog({ kind: 'password', user: dialog.user, password: temporaryPassword }),
      )
      .catch((err) => {
        toast.error(err.message);
        close();
      });

  return (
    <>
      <PageHeader
        title="Users"
        actions={
          <Button onClick={() => setDialog({ kind: 'create' })}>
            <Icon name="plus" />
            New user
          </Button>
        }
      />
      <Filters filters={filters} onChange={(changes) => setFilters({ ...filters, ...changes })} />
      <ErrorBanner error={users.error} />
      <DataTable
        caption="Users"
        columns={userColumns({
          selfId: self.id,
          isBusy: change.isPending,
          onToggle: toggle,
          onOpen: (kind, user) => setDialog({ kind, user }),
        })}
        rows={users.data?.items ?? NO_ITEMS}
        loading={users.isPending}
        empty={<EmptyState icon="users" title="No users match the filters" />}
      />
      {dialog?.kind === 'create' && (
        <CreateUserDialog
          run={run}
          onClose={close}
          onCreated={({ user, temporaryPassword }) =>
            setDialog({ kind: 'password', user, password: temporaryPassword })
          }
        />
      )}
      {dialog?.kind === 'edit' && (
        <EditUserDialog
          user={dialog.user}
          isSelf={dialog.user.id === self.id}
          run={run}
          onClose={close}
        />
      )}
      {dialog?.kind === 'packages' && (
        <PackagesDialog user={dialog.user} run={run} onClose={close} />
      )}
      <ConfirmDialog
        open={dialog?.kind === 'reset'}
        title="Reset password"
        message={`${dialog?.user?.name} gets a new temporary password; the old one stops working.`}
        confirmLabel="Reset password"
        variant="danger"
        loading={change.isPending}
        onConfirm={resetPassword}
        onCancel={close}
      />
      {dialog?.kind === 'password' && (
        <PasswordDialog user={dialog.user} password={dialog.password} onClose={close} />
      )}
    </>
  );
}
