import { toDateIST } from '@rfi/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { tokenStore } from '../../src/api/tokenStore.js';
import { currentPath, jsonResponse, makeUser, mockApi, renderApp } from '../helpers/renderApp.jsx';
import { LAYERS } from '../helpers/rfis.js';

const DONE_KM = [12, 12, 5.1, 0.3, 0, 0];
const COMPARISONS = {
  EMB: { status: 'ON_TRACK', daysBehind: 0, todayPlannedKm: 12 },
  SG: { status: 'AHEAD', daysBehind: -4, todayPlannedKm: 11.5 },
  GSB: { status: 'BEHIND', daysBehind: 21, todayPlannedKm: 7.25 },
  WMM: { status: 'BEHIND', daysBehind: 3, todayPlannedKm: 0.5 },
  DBM: { status: 'NO_PLAN', daysBehind: null, todayPlannedKm: 0 },
  BC: { status: 'AHEAD_OF_PLAN', daysBehind: null, todayPlannedKm: 0 },
};

const layerOf = ({ code, name, seq }) => ({ code, name, seq });

/** Answer of GET progress; with asOn every layer has less. atRiskKm by layer code. */
function progress(asOn, atRiskKm = {}) {
  const factor = asOn ? 0.5 : 1;
  return {
    packageId: 1,
    asOn,
    layers: LAYERS.map((layer, i) => ({
      layer: layerOf(layer),
      doneM: DONE_KM[i] * factor * 1000,
      doneKm: DONE_KM[i] * factor,
      percent: Math.round(DONE_KM[i] * factor * 50) / 10,
      atRiskKm: atRiskKm[layer.code] ?? 0,
    })),
  };
}

function plannedVsActual(asOn, statuses = COMPARISONS) {
  const today = toDateIST(new Date());
  return {
    packageId: 1,
    today,
    asOn: asOn ?? today,
    layers: LAYERS.map((layer, i) => ({
      layer: layerOf(layer),
      points: [{ month: today.slice(0, 7), plannedKm: 1, plannedCumKm: 1, actualCumKm: null }],
      todayActualKm: DONE_KM[i],
      ...statuses[layer.code],
    })),
  };
}

const SUMMARY = {
  packageId: 1,
  openRfis: { SUBMITTED: 4, SCHEDULED: 2, INSPECTED: 1 },
  overdueCount: 3,
  rejectedAwaitingResubmit: 2,
  approvedThisWeek: 5,
  atRiskCount: 1,
};

const searchOf = (path) => Object.fromEntries(new URL(path, 'http://web').searchParams);
const asOnOf = (url) => new URL(url, 'http://web').searchParams.get('asOn');

async function openDashboard(path = '/dashboard', changes = {}) {
  const fetchMock = mockApi({
    ...(await import('../helpers/rfis.js')).answersFor(
      { id: 1, allowedActions: [] },
      makeUser('PM', 'Priya'),
    ),
    'GET /packages/1/progress': ({ url }) => jsonResponse(200, progress(asOnOf(url))),
    'GET /packages/1/planned-vs-actual': ({ url }) =>
      jsonResponse(200, plannedVsActual(asOnOf(url))),
    'GET /packages/1/summary': [200, SUMMARY],
    ...changes,
  });
  renderApp(path);
  await screen.findByRole('article', { name: /^GSB/ });
  return fetchMock;
}

const card = (code) => screen.getByRole('article', { name: new RegExp(`^${code}`) });
const callsTo = (fetchMock, path) =>
  fetchMock.mock.calls.map(([url]) => url).filter((url) => url.includes(path));

// The dashboard is split off and loads Recharts; under a full parallel run that takes longer than
// a test waits, so it is loaded once before the tests.
beforeAll(() => import('../../src/pages/dashboard/DashboardPage.jsx'), 60_000);

afterEach(() => {
  tokenStore.clear();
  vi.unstubAllGlobals();
});

describe('layer cards', () => {
  test('show km, percent and how each layer stands against the plan', async () => {
    await openDashboard();
    const gsb = within(card('GSB'));
    expect(gsb.getByText('5.100 km')).toBeInTheDocument();
    expect(gsb.getByText('25.5% of the package')).toBeInTheDocument();
    expect(gsb.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25.5');
    await waitFor(() =>
      expect(gsb.getByText('21 days behind')).toHaveAttribute('data-tone', 'veryLate'),
    );
    expect(card('GSB')).toHaveTextContent('Planned to date: 7.250 km');

    const badge = (code) => card(code).querySelector('[data-tone]');
    expect(badge('EMB')).toHaveTextContent('On track');
    expect(badge('EMB')).toHaveAttribute('data-tone', 'good');
    expect(badge('SG')).toHaveTextContent('4 days ahead');
    expect(badge('WMM')).toHaveTextContent('3 days behind');
    expect(badge('WMM')).toHaveAttribute('data-tone', 'late');
    expect(badge('DBM')).toHaveTextContent('No plan');
    expect(badge('BC')).toHaveTextContent('Plan done');
    expect(within(card('DBM')).queryByText(/Planned to date/)).not.toBeInTheDocument();
  });

  test('are in build order', async () => {
    await openDashboard();
    const codes = within(screen.getByRole('region', { name: 'Layers' }))
      .getAllByRole('article')
      .map((article) => article.querySelector('.font-mono').textContent);
    expect(codes).toEqual(['EMB', 'SG', 'GSB', 'WMM', 'DBM', 'BC']);
  });

  test('show skeletons while loading', async () => {
    mockApi({
      ...(await import('../helpers/rfis.js')).answersFor({ id: 1 }, makeUser('PM')),
      'GET /packages/1/progress': () => new Promise(() => {}),
      'GET /packages/1/planned-vs-actual': () => new Promise(() => {}),
      'GET /packages/1/summary': () => new Promise(() => {}),
    });
    renderApp('/dashboard');
    await screen.findByRole('heading', { level: 1, name: 'Dashboard' });
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(document.querySelectorAll('.animate-pulse').length).toBeGreaterThan(6);
  });
});

test('summary tiles count RFIs and lead to the lists', async () => {
  await openDashboard();
  const tiles = within(screen.getByRole('region', { name: 'RFIs right now' }));
  expect(await tiles.findByRole('link', { name: /Open RFIs\s*7/ })).toHaveAttribute(
    'href',
    '/rfis?status=SUBMITTED,SCHEDULED,INSPECTED',
  );
  expect(tiles.getByRole('link', { name: /Overdue.*3/ })).toHaveAttribute('href', '/stuck');
  expect(tiles.getByRole('link', { name: /Rejected.*2/ })).toHaveAttribute(
    'href',
    '/rfis?status=REJECTED',
  );
  expect(tiles.getByText('Approved this week').nextSibling).toHaveTextContent('5');
  expect(tiles.getByText('At risk (layer below revoked)').nextSibling).toHaveTextContent('1');
});

test('variant B: a layer card shows the km at risk apart from the km done', async () => {
  await openDashboard('/dashboard', {
    'GET /packages/1/progress': ({ url }) => jsonResponse(200, progress(asOnOf(url), { WMM: 0.5 })),
  });
  expect(card('WMM')).toHaveTextContent(/0\.300 km\s*done · 0\.500 km at risk/);
  expect(card('GSB')).not.toHaveTextContent('at risk');
});

describe('as on', () => {
  test('goes into the address and loads the figures of that day', async () => {
    const fetchMock = await openDashboard();
    const picker = screen.getByLabelText('As on');
    expect(picker).toHaveValue(toDateIST(new Date()));
    expect(picker).toHaveAttribute('max', toDateIST(new Date()));

    fireEvent.change(picker, { target: { value: '2026-01-15' } });
    await waitFor(() =>
      expect(searchOf(currentPath())).toEqual({ pkg: 'PKG-1', asOn: '2026-01-15' }),
    );
    expect(await within(card('GSB')).findByText('2.550 km')).toBeInTheDocument();
    expect(callsTo(fetchMock, '/progress').at(-1)).toContain('asOn=2026-01-15');
    expect(callsTo(fetchMock, '/planned-vs-actual').at(-1)).toContain('asOn=2026-01-15');

    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    await waitFor(() => expect(currentPath()).toBe('/dashboard?pkg=PKG-1'));
    expect(await within(card('GSB')).findByText('5.100 km')).toBeInTheDocument();
  });

  test('a day in the future or not a day means today', async () => {
    const fetchMock = await openDashboard('/dashboard?asOn=2999-01-01');
    expect(callsTo(fetchMock, '/progress')[0]).not.toContain('asOn');
    fireEvent.change(screen.getByLabelText('As on'), { target: { value: '2999-02-02' } });
    expect(currentPath()).not.toContain('2999-02-02');
  });

  test('comes back from the address', async () => {
    const fetchMock = await openDashboard('/dashboard?asOn=2026-01-15');
    expect(screen.getByLabelText('As on')).toHaveValue('2026-01-15');
    expect(callsTo(fetchMock, '/progress')[0]).toContain('asOn=2026-01-15');
  });
});

describe('planned vs actual', () => {
  test('starts with the layer most behind, and tabs change it', async () => {
    await openDashboard();
    const tab = (code) => screen.getByRole('tab', { name: code });
    await screen.findByRole('tab', { name: 'GSB' });
    expect(tab('GSB')).toHaveAttribute('aria-selected', 'true');
    expect(
      await screen.findByText(/^GSB: 5\.100 km done, 7\.250 km planned as on/),
    ).toBeInTheDocument();
    fireEvent.click(tab('SG'));
    expect(tab('SG')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(/^SG: 12\.000 km done/)).toBeInTheDocument();
  });

  test('"Show all layers" shows six charts', async () => {
    await openDashboard();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Show all layers' }));
    const charts = screen.getAllByRole('region', { name: /planned vs actual$/ });
    expect(charts.map((chart) => chart.getAttribute('aria-label'))).toEqual([
      'EMB planned vs actual',
      'SG planned vs actual',
      'GSB planned vs actual',
      'WMM planned vs actual',
      'DBM planned vs actual',
      'BC planned vs actual',
    ]);
    expect(screen.queryByRole('tablist', { name: 'Layer' })).not.toBeInTheDocument();
  });

  test('without any plan it asks for one', async () => {
    const noPlan = Object.fromEntries(
      LAYERS.map(({ code }) => [code, { status: 'NO_PLAN', daysBehind: null, todayPlannedKm: 0 }]),
    );
    await openDashboard('/dashboard', {
      'GET /packages/1/planned-vs-actual': [200, plannedVsActual(null, noPlan)],
    });
    expect(await screen.findByText('No plan yet — upload one')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Upload a plan' })).toHaveAttribute('href', '/plans');
  });
});

test('shows when the figures were loaded, and errors', async () => {
  await openDashboard('/dashboard', {
    'GET /packages/1/summary': () =>
      jsonResponse(403, { code: 'FORBIDDEN_ROLE', message: 'Not for you', details: {} }),
  });
  expect(screen.getByText(/^Updated \d{2} \w{3} \d{4}, \d{2}:\d{2} IST$/)).toBeInTheDocument();
  expect(await screen.findByText('Not for you')).toBeInTheDocument();
});
