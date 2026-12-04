import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useTestClock } from '../setup.js';
import { tokenStore } from '../../src/api/tokenStore.js';
import { currentPath, jsonResponse, makeUser, mockApi, renderApp } from '../helpers/renderApp.jsx';
import { answersFor, makeDraft, makeRfi } from '../helpers/rfis.js';

const page = (items, total = items.length) => [200, { items, page: 1, pageSize: 20, total }];

/** Queries of the list calls, as plain objects. */
const listQueries = (fetchMock) =>
  fetchMock.mock.calls
    .map(([url]) => new URL(url, 'http://web'))
    .filter((url) => url.pathname === '/api/v1/rfis')
    .map((url) => Object.fromEntries(url.searchParams));

const lastQuery = (fetchMock) => listQueries(fetchMock).at(-1);

const rejected = makeRfi({
  id: 41,
  displayNo: 'PKG-1/EMB/0015',
  status: 'REJECTED',
  actionNeeded: true,
});
const ROWS = [rejected, makeRfi(), makeDraft({ id: 43, displayNo: 'Draft #43' })];

/** Opens the list and waits for its rows. */
async function openList(path = '/rfis', changes = {}, role = 'CONTRACTOR') {
  const answers = { ...answersFor(makeRfi(), makeUser(role)), 'GET /rfis': page(ROWS), ...changes };
  const fetchMock = mockApi(answers);
  renderApp(path);
  await screen.findByText('PKG-1/EMB/0015');
  return { fetchMock, answers };
}

const rowOf = (text) => screen.getByText(text).closest('tr');

afterEach(() => {
  tokenStore.clear();
  vi.unstubAllGlobals();
});

test('shows the RFIs of the package, those that need action first', async () => {
  const { fetchMock } = await openList();
  expect(lastQuery(fetchMock)).toEqual({ packageId: '1', page: '1', sort: 'action_needed:desc' });
  expect(screen.getByRole('heading', { level: 1, name: 'My RFIs' })).toBeInTheDocument();

  const cells = within(rowOf('PKG-1/GSB/0042'))
    .getAllByRole('cell')
    .map((cell) => cell.textContent);
  expect(cells.slice(0, 5)).toEqual([
    'PKG-1/GSB/0042',
    'GSB',
    '10+000 – 10+500',
    '500 m',
    'Submitted',
  ]);
  expect(cells[5]).toContain('2026');
  expect(cells[6]).toBe('Asha');
  expect(cells[7]).toMatch(/\d+ (d|h|min)/);
});

test('marks only what needs action, and has no age for what is not open', async () => {
  await openList();
  expect(within(rowOf('PKG-1/EMB/0015')).getByText('Action needed')).toBeInTheDocument();
  expect(screen.getAllByText('Action needed')).toHaveLength(1);
  const lastCell = (row) => within(row).getAllByRole('cell').at(-1);
  expect(lastCell(rowOf('PKG-1/EMB/0015'))).toHaveTextContent('–');
  expect(lastCell(rowOf('Draft #43'))).toHaveTextContent('–');
});

test('a row opens its RFI', async () => {
  await openList();
  fireEvent.click(rowOf('PKG-1/GSB/0042'));
  await waitFor(() => expect(currentPath()).toBe('/rfis/42?pkg=PKG-1'));
});

test('filters go to the API and into the address', async () => {
  const { fetchMock } = await openList('/rfis?page=2');
  fireEvent.change(await screen.findByLabelText('Layer'), { target: { value: 'GSB' } });
  fireEvent.click(screen.getByRole('button', { name: 'Draft', pressed: false }));
  fireEvent.click(screen.getByRole('button', { name: 'Submitted', pressed: false }));
  fireEvent.change(screen.getByLabelText('From'), { target: { value: '10+000' } });
  fireEvent.change(screen.getByLabelText('To'), { target: { value: '12+000' } });
  fireEvent.change(screen.getByLabelText('RFI number'), { target: { value: ' 0042 ' } });

  await waitFor(() =>
    expect(lastQuery(fetchMock)).toEqual({
      packageId: '1',
      layerCode: 'GSB',
      status: 'DRAFT,SUBMITTED',
      from: '10+000',
      to: '12+000',
      q: '0042',
      page: '1',
      sort: 'action_needed:desc',
    }),
  );
  const params = new URL(currentPath(), 'http://web').searchParams;
  expect(Object.fromEntries(params)).toEqual({
    pkg: 'PKG-1',
    layer: 'GSB',
    status: 'DRAFT,SUBMITTED',
    from: '10+000',
    to: '12+000',
    q: '0042',
  });
});

test('filters come back from the address, as after a reload', async () => {
  const { fetchMock } = await openList(
    '/rfis?pkg=PKG-1&layer=GSB&status=DRAFT,NOPE&from=10%2B000&to=abc&q=0042&page=2&sort=ch_from:asc',
  );
  expect(lastQuery(fetchMock)).toEqual({
    packageId: '1',
    layerCode: 'GSB',
    status: 'DRAFT',
    from: '10+000',
    q: '0042',
    page: '2',
    sort: 'ch_from:asc',
  });
  expect(await screen.findByRole('option', { name: /^GSB/ })).toBeInTheDocument();
  expect(screen.getByLabelText('Layer')).toHaveValue('GSB');
  expect(screen.getByLabelText('RFI number')).toHaveValue('0042');
  expect(screen.getByLabelText('From')).toHaveValue('10+000');
  expect(screen.getByLabelText('To')).toHaveValue('');
  expect(screen.getByRole('button', { name: 'Draft', pressed: true })).toBeInTheDocument();
});

test('a reversed chainage window is not sent', async () => {
  const { fetchMock } = await openList('/rfis?from=10%2B000');
  fireEvent.change(screen.getByLabelText('To'), { target: { value: '09+000' } });
  expect(screen.getByText('Must be after the start')).toBeInTheDocument();
  expect(lastQuery(fetchMock)).not.toHaveProperty('to');
});

test.each([
  ['the button', () => fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))],
  ['the link of the page', () => fireEvent.click(screen.getByRole('link', { name: 'My RFIs' }))],
])('%s clears the filters and their inputs', async (_name, clear) => {
  const { fetchMock } = await openList('/rfis?pkg=PKG-1&q=0042&from=10%2B000&status=DRAFT');
  // Timers under the test's control: run past the delay of the search (300 ms) without waiting.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], now: Date.now() });
  clear();
  await act(() => vi.advanceTimersByTimeAsync(400));
  useTestClock(new Date());

  await waitFor(() => expect(screen.getByLabelText('RFI number')).toHaveValue(''));
  expect(screen.getByLabelText('From')).toHaveValue('');
  // An old search text did not come back after the delay.
  await waitFor(() => expect(currentPath()).toBe('/rfis?pkg=PKG-1'));
  expect(lastQuery(fetchMock)).toEqual({ packageId: '1', page: '1', sort: 'action_needed:desc' });
});

test('headers sort, and pages can be turned', async () => {
  const { fetchMock } = await openList('/rfis', { 'GET /rfis': page(ROWS, 45) });
  fireEvent.click(screen.getByRole('button', { name: 'Chainage' }));
  await waitFor(() => expect(lastQuery(fetchMock).sort).toBe('ch_from:asc'));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  await waitFor(() => expect(lastQuery(fetchMock).page).toBe('2'));
  expect(currentPath()).toContain('page=2');
});

test('a page behind the last one leads back to the first', async () => {
  const { fetchMock } = await openList('/rfis?page=9', {
    'GET /rfis': ({ url }) => jsonResponse(...(url.includes('page=9') ? page([], 3) : page(ROWS))),
  });
  expect(lastQuery(fetchMock).page).toBe('1');
});

test('another package shows its own RFIs', async () => {
  const { fetchMock } = await openList();
  fireEvent.change(screen.getByLabelText('Package'), { target: { value: 'PKG-2' } });
  await waitFor(() => expect(lastQuery(fetchMock).packageId).toBe('2'));
});

describe('nothing to show', () => {
  const open = (path, role = 'CONTRACTOR') => {
    mockApi({ ...answersFor(makeRfi(), makeUser(role)), 'GET /rfis': page([]) });
    renderApp(path);
  };

  test('a contractor is asked to raise the first RFI', async () => {
    open('/rfis');
    expect(
      await screen.findByText('No RFIs yet — raise your first inspection request.'),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'New RFI' }).at(-1)).toHaveAttribute(
      'href',
      '/rfis/new',
    );
  });

  test('others are only told', async () => {
    open('/rfis', 'ENGINEER');
    expect(await screen.findByText('No RFIs yet')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'New RFI' })).not.toBeInTheDocument();
  });

  test('with filters, they can be cleared', async () => {
    open('/rfis?q=nope');
    expect(await screen.findByText('No RFIs match the filters')).toBeInTheDocument();
  });
});

test('engineers see "All RFIs" without the button', async () => {
  await openList('/rfis', {}, 'ENGINEER');
  expect(screen.getByRole('heading', { level: 1, name: 'All RFIs' })).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'New RFI' })).not.toBeInTheDocument();
});

test('shows why the list cannot be loaded', async () => {
  mockApi({
    ...answersFor(makeRfi()),
    'GET /rfis': () => jsonResponse(403, { code: 'FORBIDDEN', message: 'Not yours', details: {} }),
  });
  renderApp('/rfis');
  expect(await screen.findByText('Not yours')).toBeInTheDocument();
});
