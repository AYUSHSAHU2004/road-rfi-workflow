import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { tokenStore } from '../../src/api/tokenStore.js';
import { currentPath, jsonResponse, makeUser, mockApi, renderApp } from '../helpers/renderApp.jsx';
import { answersFor, makeRfi } from '../helpers/rfis.js';
import { TEST_NOW } from '../setup.js';

const HOUR = 3_600_000;
const ago = (hours) => new Date(TEST_NOW.getTime() - hours * HOUR).toISOString();

const row = (id, changes) =>
  makeRfi({ id, displayNo: `PKG-1/GSB/00${id}`, submittedAt: ago(10), version: id, ...changes });

const TO_SCHEDULE = [
  row(11, { overdue: true, submittedAt: ago(80) }),
  row(12, { overdue: true, submittedAt: ago(50) }),
  row(13, { submittedAt: ago(5) }),
];
const SCHEDULED = [
  row(21, { status: 'SCHEDULED', overdue: true, scheduledAt: ago(30) }),
  row(22, { status: 'SCHEDULED', scheduledAt: TEST_NOW.toISOString() }),
  row(23, { status: 'SCHEDULED', scheduledAt: ago(-48) }),
];
const TO_DECIDE = [row(31, { status: 'INSPECTED', inspectionNotes: 'All fine' })];

const page = (items) => jsonResponse(200, { items, page: 1, pageSize: 50, total: items.length });

/** Answers the list by status, as the API would. */
function answerLists({ url }) {
  const status = new URL(url, 'http://web').searchParams.get('status');
  const lists = { SUBMITTED: TO_SCHEDULE, SCHEDULED, INSPECTED: TO_DECIDE };
  return page(lists[status]);
}

async function openQueue(path = '/queue', changes = {}, firstRow = 'PKG-1/GSB/0011') {
  const answers = {
    ...answersFor(makeRfi(), makeUser('ENGINEER', 'Ravi')),
    'GET /rfis': answerLists,
    ...changes,
  };
  const fetchMock = mockApi(answers);
  renderApp(path);
  await screen.findByText(firstRow);
  return { fetchMock, answers };
}

const listQueries = (fetchMock) =>
  fetchMock.mock.calls
    .map(([url]) => new URL(url, 'http://web'))
    .filter((url) => url.pathname === '/api/v1/rfis')
    .map((url) => Object.fromEntries(url.searchParams));

const tab = (name) => screen.getByRole('tab', { name: new RegExp(`^${name}`) });
const rowOf = (text) => screen.getByText(text).closest('tr');

afterEach(() => {
  tokenStore.clear();
  vi.unstubAllGlobals();
});

test('asks for the three tabs, overdue first, and shows their counts', async () => {
  const { fetchMock } = await openQueue();
  const base = { packageId: '1', sort: 'overdue:desc', page: '1', pageSize: '50' };
  expect(listQueries(fetchMock)).toEqual(
    expect.arrayContaining([
      { ...base, status: 'SUBMITTED' },
      { ...base, status: 'SCHEDULED', assignedTo: 'me' },
      { ...base, status: 'INSPECTED', assignedTo: 'me' },
    ]),
  );
  await waitFor(() => expect(tab('To schedule')).toHaveTextContent('To schedule3'));
  expect(tab('Scheduled')).toHaveTextContent('3');
  expect(tab('To decide')).toHaveTextContent('1');
  expect(tab('To schedule')).toHaveAttribute('aria-selected', 'true');
});

test('overdue rows come first, with a red line and a badge', async () => {
  await openQueue();
  const numbers = within(screen.getByRole('tabpanel'))
    .getAllByRole('row')
    .slice(1)
    .map((tr) => within(tr).getAllByRole('cell')[0].textContent);
  expect(numbers).toEqual(['PKG-1/GSB/0011Overdue', 'PKG-1/GSB/0012Overdue', 'PKG-1/GSB/0013']);
  expect(rowOf('PKG-1/GSB/0011').className).toContain('border-l-status-rejected');
  expect(rowOf('PKG-1/GSB/0013').className).not.toContain('border-l-status-rejected');
  const cells = within(rowOf('PKG-1/GSB/0011')).getAllByRole('cell');
  expect(cells[3]).toHaveTextContent('Test User');
  expect(cells[5]).toHaveTextContent('3 d 8 h');
});

test('"Scheduled" splits the visits into overdue, today and upcoming', async () => {
  await openQueue('/queue?tab=scheduled', {}, 'PKG-1/GSB/0021');
  const sections = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
  expect(sections).toEqual(['Overdue (1)', 'Today (1)', 'Upcoming (1)']);
  expect(within(rowOf('PKG-1/GSB/0023')).getByRole('button')).toHaveTextContent('Inspect');
});

test('tabs go into the address', async () => {
  await openQueue();
  fireEvent.click(tab('To decide'));
  expect(await screen.findByText('PKG-1/GSB/0031')).toBeInTheDocument();
  expect(currentPath()).toContain('tab=decide');
});

test('a row opens its RFI, its button the dialog', async () => {
  await openQueue();
  fireEvent.click(screen.getByRole('button', { name: 'Schedule PKG-1/GSB/0012' }));
  expect(screen.getByRole('dialog', { name: 'Schedule PKG-1/GSB/0012' })).toBeInTheDocument();
  expect(currentPath()).toBe('/queue?pkg=PKG-1');
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

  fireEvent.click(rowOf('PKG-1/GSB/0012'));
  await waitFor(() => expect(currentPath()).toBe('/rfis/12?pkg=PKG-1'));
});

test('Decide leads to the chosen dialog and sends the version of the row', async () => {
  const { fetchMock } = await openQueue(
    '/queue?tab=decide',
    { 'POST /rfis/31/approve': () => jsonResponse(200, { ...TO_DECIDE[0], status: 'APPROVED' }) },
    'PKG-1/GSB/0031',
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Decide PKG-1/GSB/0031' }));
  const chooser = screen.getByRole('dialog', { name: 'Decide PKG-1/GSB/0031' });
  expect(within(chooser).getByText('All fine')).toBeInTheDocument();
  fireEvent.click(within(chooser).getByRole('button', { name: 'Approve' }));

  const approve = screen.getByRole('dialog', { name: 'Approve PKG-1/GSB/0031' });
  fireEvent.click(within(approve).getByRole('button', { name: 'Approve' }));
  expect(await screen.findByText('PKG-1/GSB/0031 approved')).toBeInTheDocument();
  const [, options] = fetchMock.mock.calls.find(([url]) => url.endsWith('/31/approve'));
  expect(JSON.parse(options.body)).toEqual({ version: 31, remarks: '' });
});

test('a partial approval from the queue sends the version of the row, not a newer one', async () => {
  const newer = { ...TO_DECIDE[0], version: 99, revisionChain: [{ ...TO_DECIDE[0] }] };
  const { fetchMock } = await openQueue(
    '/queue?tab=decide',
    {
      'GET /rfis/31': [200, newer],
      'POST /rfis/31/partial-approve': () =>
        jsonResponse(409, { code: 'STALE_RFI', message: 'Changed meanwhile', details: {} }),
    },
    'PKG-1/GSB/0031',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Decide PKG-1/GSB/0031' }));
  fireEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Partly approve' }),
  );
  const dialog = screen.getByRole('dialog', { name: 'Partly approve PKG-1/GSB/0031' });
  await within(dialog).findByText(/becomes R1 for the contractor/);
  fireEvent.change(within(dialog).getByLabelText(/^Reason/), { target: { value: 'Cracks seen' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Approve part' }));

  expect(await screen.findByText('Changed meanwhile')).toBeInTheDocument();
  const [, options] = fetchMock.mock.calls.find(([url]) => url.endsWith('/31/partial-approve'));
  expect(JSON.parse(options.body).version).toBe(31);
});

test('a stale action shows the banner and loads the queue again', async () => {
  const STALE = 'This RFI was already scheduled by Anita Singh at 02 Dec 2026, 10:00 IST.';
  const { fetchMock } = await openQueue('/queue', {
    'POST /rfis/11/schedule': () =>
      jsonResponse(409, { code: 'STALE_RFI', message: STALE, details: {} }),
  });
  const before = listQueries(fetchMock).length;
  fireEvent.click(screen.getByRole('button', { name: 'Schedule PKG-1/GSB/0011' }));
  fireEvent.change(screen.getByLabelText(/^Site visit/), { target: { value: '2099-01-01T10:00' } });
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Schedule' }));

  expect(await screen.findByText(STALE)).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await waitFor(() => expect(listQueries(fetchMock).length).toBe(before + 3));
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
  await waitFor(() => expect(listQueries(fetchMock).length).toBe(before + 6));
  expect(screen.queryByText(STALE)).not.toBeInTheDocument();
});

test('empty tabs say so', async () => {
  mockApi({
    ...answersFor(makeRfi(), makeUser('ENGINEER')),
    'GET /rfis': () => page([]),
  });
  renderApp('/queue');
  expect(await screen.findByText('Nothing to schedule')).toBeInTheDocument();
});
