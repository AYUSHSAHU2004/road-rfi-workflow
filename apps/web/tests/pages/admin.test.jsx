import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { tokenStore } from '../../src/api/tokenStore.js';
import { jsonResponse, makeUser, mockApi, renderApp, sessionOf } from '../helpers/renderApp.jsx';
import { bodyOf, LAYERS, writesOf } from '../helpers/rfis.js';
import { STRIP_PACKAGES } from '../helpers/strip.js';

const ADMIN = makeUser('ADMIN', 'Arjun');
const COMPANIES = [
  { id: 1, name: 'Client', type: 'CLIENT' },
  { id: 2, name: 'Shree Infra', type: 'CONTRACTOR' },
];
const PACKAGES = [
  {
    id: 1,
    code: 'PKG-1',
    name: 'Section A',
    startCh: 0,
    endCh: 20000,
    startChLabel: '0+000',
    endChLabel: '20+000',
    lengthM: 20000,
    contractorCompany: { id: 2, name: 'Shree Infra' },
  },
];
const person = (id, name, role, active = true, packages = []) => ({
  id,
  name,
  email: `${name.toLowerCase()}@demo.com`,
  role,
  active,
  company: role === 'CONTRACTOR' ? COMPANIES[1] : COMPANIES[0],
  packages,
});
const USERS = [
  person(7, 'Arjun', 'ADMIN'),
  person(8, 'Ravi', 'ENGINEER', true, [{ id: 1, code: 'PKG-1' }]),
  person(9, 'Suresh', 'CONTRACTOR'),
];

const refusal = (status, code, message) => () =>
  jsonResponse(status, { code, message, details: {} });

function openAdmin(path, changes = {}) {
  const fetchMock = mockApi({
    ...sessionOf(ADMIN, STRIP_PACKAGES),
    'GET /layers': [200, { items: LAYERS }],
    'GET /admin/companies': [200, { items: COMPANIES }],
    'GET /admin/packages': [200, { items: PACKAGES }],
    'GET /admin/users': [200, { items: USERS }],
    'GET /admin/layers': [200, { items: LAYERS }],
    ...changes,
  });
  renderApp(path);
  return fetchMock;
}

const row = (text) => screen.getByText(text).closest('tr');
const dialog = () => screen.getByRole('dialog');
const field = (label) => within(dialog()).getByLabelText(new RegExp(`^${label}`));

afterEach(() => {
  tokenStore.clear();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('users', () => {
  test('the table has no deactivate switch for the admin who is logged in', async () => {
    openAdmin('/admin/users');
    await screen.findByText('ravi@demo.com');
    expect(within(row('arjun@demo.com')).queryByRole('switch')).not.toBeInTheDocument();
    expect(within(row('arjun@demo.com')).getByText('You')).toBeInTheDocument();
    expect(within(row('ravi@demo.com')).getByRole('switch', { name: 'Ravi active' })).toBeChecked();
    expect(within(row('suresh@demo.com')).getByText('by company')).toBeInTheDocument();
    expect(within(row('suresh@demo.com')).queryByRole('button', { name: /^Packages/ })).toBeNull();
  });

  test('the switch deactivates another user', async () => {
    const fetchMock = openAdmin('/admin/users', {
      'PUT /admin/users/8': [200, { ...USERS[1], active: false }],
    });
    fireEvent.click(await screen.findByRole('switch', { name: 'Ravi active' }));
    expect(await screen.findByText('Ravi is inactive now')).toBeInTheDocument();
    expect(JSON.parse(bodyOf(fetchMock, 'PUT', '/admin/users/8'))).toEqual({ active: false });
  });

  test('filters go to the API', async () => {
    const fetchMock = openAdmin('/admin/users');
    await screen.findByText('ravi@demo.com');
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'ENGINEER' } });
    fireEvent.change(screen.getByLabelText('Active'), { target: { value: 'false' } });
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'rav' } });
    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([url]) => url)).toContain(
        '/api/v1/admin/users?q=rav&role=ENGINEER&active=false',
      ),
    );
  });

  test('a new user gets a temporary password that is shown once', async () => {
    const created = person(10, 'Neha', 'PM');
    const fetchMock = openAdmin('/admin/users', {
      'POST /admin/users': [201, { user: created, temporaryPassword: 'Tmp-4821-xk' }],
    });
    fireEvent.click(await screen.findByRole('button', { name: 'New user' }));
    fireEvent.change(field('Name'), { target: { value: 'Neha' } });
    fireEvent.change(field('Email'), { target: { value: 'neha@demo.com' } });
    fireEvent.change(field('Role'), { target: { value: 'PM' } });
    const companies = within(field('Company'))
      .getAllByRole('option')
      .map((o) => o.textContent);
    expect(companies).toEqual(['Choose a company', 'Client']);
    fireEvent.change(field('Company'), { target: { value: '1' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Create user' }));

    const shown = await screen.findByRole('dialog', { name: 'Temporary password for Neha' });
    expect(within(shown).getByLabelText('Temporary password')).toHaveTextContent('Tmp-4821-xk');
    expect(JSON.parse(bodyOf(fetchMock, 'POST', '/admin/users'))).toEqual({
      name: 'Neha',
      email: 'neha@demo.com',
      role: 'PM',
      companyId: 1,
    });
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    fireEvent.click(within(shown).getByRole('button', { name: 'Copy' }));
    expect(writeText).toHaveBeenCalledWith('Tmp-4821-xk');
    fireEvent.click(within(shown).getByRole('button', { name: 'Done' }));
    expect(screen.queryByText('Tmp-4821-xk')).not.toBeInTheDocument();
  });

  test('an error of the API stays in the dialog', async () => {
    openAdmin('/admin/users', {
      'POST /admin/users': refusal(409, 'DUPLICATE', 'The email neha@demo.com is taken'),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'New user' }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Create user' }));
    expect(
      await within(dialog()).findByText('The email neha@demo.com is taken'),
    ).toBeInTheDocument();
  });

  test('the admin cannot change their own role or deactivate themselves', async () => {
    openAdmin('/admin/users');
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Arjun' }));
    expect(field('Role')).toBeDisabled();
    expect(within(dialog()).getByRole('checkbox')).toBeDisabled();
  });

  test('editing sends only what changed', async () => {
    const fetchMock = openAdmin('/admin/users', { 'PUT /admin/users/8': [200, USERS[1]] });
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Ravi' }));
    expect(field('Role')).toBeEnabled();
    fireEvent.change(field('Name'), { target: { value: 'Ravi K' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(JSON.parse(bodyOf(fetchMock, 'PUT', '/admin/users/8'))).toEqual({ name: 'Ravi K' });
  });

  test('packages are chosen with checkboxes', async () => {
    const fetchMock = openAdmin('/admin/users', { 'PUT /admin/users/8/packages': [200, USERS[1]] });
    fireEvent.click(await screen.findByRole('button', { name: 'Packages Ravi' }));
    const box = await within(dialog()).findByRole('checkbox', { name: 'PKG-1 Section A' });
    expect(box).toBeChecked();
    fireEvent.click(box);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save packages' }));
    await waitFor(() => expect(writesOf(fetchMock)).toEqual(['PUT /admin/users/8/packages']));
    expect(JSON.parse(bodyOf(fetchMock, 'PUT', '/admin/users/8/packages'))).toEqual({
      packageIds: [],
    });
  });

  test('a reset password is shown after asking', async () => {
    openAdmin('/admin/users', {
      'POST /admin/users/8/reset-password': [200, { temporaryPassword: 'New-1234-ab' }],
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Reset password Ravi' }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Reset password' }));
    const shown = await screen.findByRole('dialog', { name: 'Temporary password for Ravi' });
    expect(within(shown).getByText('New-1234-ab')).toBeInTheDocument();
  });
});

describe('packages', () => {
  test('a new package is sent with km+m bounds', async () => {
    const fetchMock = openAdmin('/admin/packages', {
      'POST /admin/packages': [201, { ...PACKAGES[0], id: 3, code: 'PKG-3' }],
    });
    fireEvent.click(await screen.findByRole('button', { name: 'New package' }));
    fireEvent.change(field('Code'), { target: { value: 'pkg-3' } });
    fireEvent.change(field('Name'), { target: { value: 'Section C' } });
    await within(dialog()).findByRole('option', { name: 'Shree Infra' });
    fireEvent.change(field('Contractor'), { target: { value: '2' } });
    fireEvent.change(field('From'), { target: { value: '40+000' } });
    fireEvent.change(field('To'), { target: { value: '60+000' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save package' }));
    expect(await screen.findByText('PKG-3 saved')).toBeInTheDocument();
    expect(JSON.parse(bodyOf(fetchMock, 'POST', '/admin/packages'))).toEqual({
      code: 'PKG-3',
      name: 'Section C',
      contractorCompanyId: 2,
      startCh: '40+000',
      endCh: '60+000',
    });
  });

  test('bounds that would leave RFIs outside show the 409 of the API', async () => {
    const fetchMock = openAdmin('/admin/packages', {
      'PUT /admin/packages/1': refusal(409, 'RFIS_OUTSIDE', '3 RFIs would be outside the package'),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Edit PKG-1' }));
    fireEvent.change(field('To'), { target: { value: '15+000' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save package' }));
    expect(
      await within(dialog()).findByText('3 RFIs would be outside the package'),
    ).toBeInTheDocument();
    expect(JSON.parse(bodyOf(fetchMock, 'PUT', '/admin/packages/1'))).toEqual({ endCh: '15+000' });
  });
});

test('layers are renamed in place', async () => {
  const fetchMock = openAdmin('/admin/layers', { 'PUT /admin/layers/3': [200, LAYERS[2]] });
  fireEvent.click(await screen.findByRole('button', { name: 'Rename GSB' }));
  fireEvent.change(screen.getByLabelText('Name of GSB'), { target: { value: 'Granular base' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByText('GSB renamed')).toBeInTheDocument();
  expect(JSON.parse(bodyOf(fetchMock, 'PUT', '/admin/layers/3'))).toEqual({
    name: 'Granular base',
  });
  expect(screen.queryByRole('columnheader', { name: 'Curing hours' })).not.toBeInTheDocument();
});

test('a refused rename stays open with the message, and can be sent again', async () => {
  openAdmin('/admin/layers', {
    'PUT /admin/layers/3': refusal(409, 'DUPLICATE', 'A layer with this name already exists'),
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Rename GSB' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByText('A layer with this name already exists')).toBeInTheDocument();
  expect(screen.getByLabelText('Name of GSB')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
});

describe('audit log', () => {
  const ENTRIES = [
    {
      entity: 'rfi',
      entityId: '42',
      id: 3,
      action: 'STATUS_CHANGE',
      field: 'status',
      oldValue: 'SUBMITTED',
      newValue: 'SCHEDULED',
      actor: { id: 8, name: 'Ravi' },
      at: '2026-12-02T04:30:00.000Z',
    },
    {
      entity: 'user',
      entityId: '10',
      id: 2,
      action: 'CREATE',
      field: null,
      oldValue: null,
      newValue: { name: 'Neha', role: 'PM' },
      actor: { id: 7, name: 'Arjun' },
      at: '2026-12-02T04:00:00.000Z',
    },
  ];
  const audit = [200, { items: ENTRIES, page: 1, pageSize: 25, total: 60 }];

  test('shows who changed what, links RFIs and filters on the server', async () => {
    const fetchMock = openAdmin('/admin/audit', { 'GET /admin/audit': audit });
    const rfiRow = (await screen.findByRole('link', { name: 'RFI 42' })).closest('tr');
    expect(screen.getByRole('link', { name: 'RFI 42' })).toHaveAttribute('href', '/rfis/42');
    expect(within(rfiRow).getByText('Submitted')).toBeInTheDocument();
    expect(within(rfiRow).getByText('Scheduled')).toBeInTheDocument();
    expect(within(rfiRow).getByText(/02 Dec 2026, 10:00 IST/)).toBeInTheDocument();
    expect(within(row('user 10')).getByText('{"name":"Neha","role":"PM"}')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Record'), { target: { value: 'rfi' } });
    fireEvent.change(screen.getByLabelText('Actor'), { target: { value: '8' } });
    fireEvent.change(screen.getByLabelText('From (IST)'), { target: { value: '2026-12-01' } });
    await waitFor(() =>
      expect(fetchMock.mock.calls.map(([url]) => url)).toContain(
        '/api/v1/admin/audit?entity=rfi&actorId=8&from=2026-12-01&page=1&pageSize=25',
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(fetchMock.mock.calls.at(-1)[0]).toContain('page=2'));
  });

  test('the demo reset is hidden unless the build is for the demo', async () => {
    openAdmin('/admin/audit', { 'GET /admin/audit': audit });
    await screen.findByRole('link', { name: 'RFI 42' });
    expect(screen.queryByText('Danger zone')).not.toBeInTheDocument();
  });

  test('the demo reset needs RESET typed in', async () => {
    vi.stubEnv('VITE_DEMO_MODE', 'true');
    const fetchMock = openAdmin('/admin/audit', {
      'GET /admin/audit': audit,
      'POST /admin/reset-demo': () => jsonResponse(204, null),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Reset demo' }));
    const reset = within(dialog()).getByRole('button', { name: 'Reset all data' });
    expect(reset).toBeDisabled();
    fireEvent.change(within(dialog()).getByLabelText('Type RESET to confirm'), {
      target: { value: 'reset' },
    });
    expect(reset).toBeDisabled();
    fireEvent.change(within(dialog()).getByLabelText('Type RESET to confirm'), {
      target: { value: 'RESET' },
    });
    fireEvent.click(reset);
    expect(await screen.findByText('The demo data is fresh again')).toBeInTheDocument();
    expect(JSON.parse(bodyOf(fetchMock, 'POST', '/admin/reset-demo'))).toEqual({
      confirm: 'RESET',
    });
  });
});
