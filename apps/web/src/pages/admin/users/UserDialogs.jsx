import { ROLES } from '@rfi/shared';
import { useState } from 'react';
import { sendAdmin, useAdminList } from '../../../api/hooks/useAdmin.js';
import Field from '../../../components/ui/Field.jsx';
import FormDialog from '../../../components/ui/FormDialog.jsx';
import { Input, Select } from '../../../components/ui/inputs.jsx';
import { ROLE_LABELS } from '../../../lib/roles.js';

const NO_ITEMS = [];

/** Contractors belong to a contractor company, everyone else to a client company. */
const companyTypeOf = (role) => (role === ROLES.CONTRACTOR ? 'CONTRACTOR' : 'CLIENT');

function RoleSelect({ value, onChange, disabled }) {
  return (
    <Field label="Role" required hint={disabled ? 'You cannot change your own role' : undefined}>
      {(props) => (
        <Select
          {...props}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
        >
          {Object.values(ROLES).map((role) => (
            <option key={role} value={role}>
              {ROLE_LABELS[role]}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

/** Companies that fit the role; the API refuses others. */
function CompanySelect({ role, value, onChange }) {
  const companies = useAdminList('companies').data?.items ?? NO_ITEMS;
  const fitting = companies.filter(({ type }) => type === companyTypeOf(role));
  return (
    <Field label="Company" required>
      {(props) => (
        <Select {...props} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">Choose a company</option>
          {fitting.map((company) => (
            <option key={company.id} value={company.id}>
              {company.name}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

function TextInput({ label, value, onChange, type = 'text' }) {
  return (
    <Field label={label} required>
      {(props) => (
        <Input {...props} type={type} value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </Field>
  );
}

/**
 * Creates a user; the page then shows the temporary password.
 * @param {{ onClose: () => void, onCreated: (result: { user: object, temporaryPassword: string }) => void, run: Function }} props
 */
export function CreateUserDialog({ onClose, onCreated, run }) {
  const [form, setForm] = useState({ name: '', email: '', role: ROLES.CONTRACTOR, companyId: '' });
  const change = (changes) => setForm({ ...form, ...changes });
  const handleSubmit = () =>
    run(() => sendAdmin('POST', 'users', { ...form, companyId: Number(form.companyId) })).then(
      onCreated,
    );
  return (
    <FormDialog
      title="New user"
      submitLabel="Create user"
      onSubmit={handleSubmit}
      onClose={onClose}
    >
      <TextInput label="Name" value={form.name} onChange={(name) => change({ name })} />
      <TextInput
        label="Email"
        type="email"
        value={form.email}
        onChange={(email) => change({ email })}
      />
      <RoleSelect value={form.role} onChange={(role) => change({ role, companyId: '' })} />
      <CompanySelect
        role={form.role}
        value={form.companyId}
        onChange={(companyId) => change({ companyId })}
      />
    </FormDialog>
  );
}

/** Fields whose value differs from the user's, with the company as an id. */
function changedFields(form, user) {
  const before = {
    name: user.name,
    role: user.role,
    companyId: String(user.company.id),
    active: user.active,
  };
  const changed = Object.entries(form).filter(([field, value]) => value !== before[field]);
  return Object.fromEntries(
    changed.map(([field, value]) => [field, field === 'companyId' ? Number(value) : value]),
  );
}

/**
 * Changes name, role, company and whether the account is active; role and active are fixed for
 * the admin's own account.
 */
export function EditUserDialog({ user, isSelf, onClose, run }) {
  const [form, setForm] = useState({
    name: user.name,
    role: user.role,
    companyId: String(user.company.id),
    active: user.active,
  });
  const change = (changes) => setForm({ ...form, ...changes });
  const handleSubmit = () => {
    const changes = changedFields(form, user);
    if (Object.keys(changes).length === 0) {
      onClose();
      return undefined;
    }
    return run(() => sendAdmin('PUT', `users/${user.id}`, changes)).then(onClose);
  };
  return (
    <FormDialog
      title={`Edit ${user.name}`}
      submitLabel="Save"
      onSubmit={handleSubmit}
      onClose={onClose}
    >
      <TextInput label="Name" value={form.name} onChange={(name) => change({ name })} />
      <RoleSelect
        value={form.role}
        disabled={isSelf}
        onChange={(role) => change({ role, companyId: '' })}
      />
      <CompanySelect
        role={form.role}
        value={form.companyId}
        onChange={(companyId) => change({ companyId })}
      />
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={form.active}
          disabled={isSelf}
          onChange={(e) => change({ active: e.target.checked })}
          className="h-4 w-4 rounded border-slate-300"
        />
        Active {isSelf && <span className="text-slate-500">(not for your own account)</span>}
      </label>
    </FormDialog>
  );
}

/** Chooses the packages of a user; the list replaces the old one. */
export function PackagesDialog({ user, onClose, run }) {
  const packages = useAdminList('packages').data?.items ?? NO_ITEMS;
  const [chosen, setChosen] = useState(() => new Set(user.packages.map(({ id }) => id)));
  const toggle = (id) => {
    const next = new Set(chosen);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setChosen(next);
  };
  const handleSubmit = () =>
    run(() => sendAdmin('PUT', `users/${user.id}/packages`, { packageIds: [...chosen] })).then(
      onClose,
    );
  return (
    <FormDialog
      title={`Packages of ${user.name}`}
      submitLabel="Save packages"
      onSubmit={handleSubmit}
      onClose={onClose}
    >
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm text-slate-600">
          {user.role === ROLES.CONTRACTOR
            ? 'Contractors see the packages of their company; this list is for the others.'
            : 'The user sees only the packages ticked here.'}
        </legend>
        {packages.map((pkg) => (
          <label key={pkg.id} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={chosen.has(pkg.id)}
              onChange={() => toggle(pkg.id)}
              className="h-4 w-4 rounded border-slate-300"
            />
            <span className="font-semibold">{pkg.code}</span> {pkg.name}
          </label>
        ))}
      </fieldset>
    </FormDialog>
  );
}
