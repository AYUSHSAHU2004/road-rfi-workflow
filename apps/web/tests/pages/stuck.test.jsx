import { fireEvent, render, screen, within } from '@testing-library/react';
import { tokenStore } from '../../src/api/tokenStore.js';
import { readText } from '../../src/lib/files.js';
import StripView from '../../src/components/strip/StripView.jsx';
import {
  currentPath,
  jsonResponse,
  makeUser,
  mockApi,
  renderApp,
  sessionOf,
} from '../helpers/renderApp.jsx';
import { LAYERS } from '../helpers/rfis.js';
import { STRIP_LAYERS, STRIP_PACKAGES } from '../helpers/strip.js';

const layer = (code) => {
  const { name, seq } = LAYERS.find((l) => l.code === code);
  return { code, name, seq };
};
const idle = (code, next, from, to, daysIdle) => ({
  layer: layer(code),
  nextLayer: layer(next),
  from,
  to,
  fromLabel: `${Math.floor(from / 1000)}+${String(from % 1000).padStart(3, '0')}`,
  toLabel: `${Math.floor(to / 1000)}+${String(to % 1000).padStart(3, '0')}`,
  approvedOn: '2026-09-20T06:00:00.000Z',
  daysIdle,
});

const STUCK = {
  packageId: 1,
  idleDays: 30,
  waitingHours: 48,
  idle: [
    idle('GSB', 'WMM', 0, 3000, 72),
    idle('SG', 'GSB', 5000, 6000, 45),
    idle('EMB', 'SG', 14000, 14500, 31),
  ],
  waiting: [
    {
      id: 61,
      displayNo: 'PKG-1/EMB/0016',
      layer: layer('EMB'),
      from: 12000,
      to: 12500,
      fromLabel: '12+000',
      toLabel: '12+500',
      status: 'SUBMITTED',
      submittedAt: '2026-11-29T06:00:00.000Z',
      scheduledAt: null,
      hoursWaiting: 60,
      assignedEngineer: null,
    },
  ],
};

async function openStuck(stuck = STUCK) {
  mockApi({
    ...sessionOf(makeUser('PM'), STRIP_PACKAGES),
    'GET /packages/1/stuck': [200, stuck],
    'GET /packages/1/strip': [200, { packageId: 1, layers: STRIP_LAYERS }],
  });
  renderApp('/stuck');
  await screen.findByText('2 days', { exact: false }).catch(() => null);
  return screen.findByRole('table', { name: 'Idle stretches' });
}

afterEach(() => {
  tokenStore.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('shows both lists with counts and the rules used', async () => {
  await openStuck();
  expect(screen.getByRole('heading', { name: 'Idle stretches (3)' })).toBeInTheDocument();
  expect(
    screen.getByRole('heading', { name: 'Waiting for inspection over 48 h (1)' }),
  ).toBeInTheDocument();
  expect(
    screen.getByText(/Idle = approved more than 30 days ago with no RFI of the next layer/),
  ).toBeInTheDocument();
  const waiting = within(screen.getByRole('table', { name: 'RFIs waiting for inspection' }));
  expect(waiting.getByRole('link', { name: 'PKG-1/EMB/0016' })).toHaveAttribute('href', '/rfis/61');
  expect(waiting.getByText('60 h')).toBeInTheDocument();
});

test('days idle are red after 60, amber after 30', async () => {
  await openStuck();
  expect(screen.getByText('72 days')).toHaveClass('text-red-800');
  expect(screen.getByText('45 days')).toHaveClass('text-amber-900');
  expect(screen.getByText('31 days')).toHaveClass('text-amber-900');
  const cells = within(screen.getByText('72 days').closest('tr')).getAllByRole('cell');
  expect(cells.map((cell) => cell.textContent).slice(1, 3)).toEqual(['0+000 – 3+000', '3000 m']);
});

test('the colours change after 30 and after 60 days, not at them', async () => {
  const idleRows = [
    idle('GSB', 'WMM', 0, 1000, 61),
    idle('GSB', 'WMM', 1000, 2000, 60),
    idle('GSB', 'WMM', 2000, 3000, 30),
    idle('GSB', 'WMM', 3000, 4000, 31),
  ];
  await openStuck({ ...STUCK, idle: idleRows });
  const colours = (text) =>
    ['text-red-800', 'text-amber-900', 'text-slate-700'].filter((name) =>
      screen.getByText(text).classList.contains(name),
    );
  expect(colours('61 days')).toEqual(['text-red-800']);
  expect(colours('60 days')).toEqual(['text-amber-900']);
  expect(colours('31 days')).toEqual(['text-amber-900']);
  expect(colours('30 days')).toEqual(['text-slate-700']);
});

test('a row opens the strip zoomed to that stretch', async () => {
  await openStuck();
  fireEvent.click(screen.getByText('72 days').closest('tr'));
  await screen.findByRole('heading', { level: 1, name: 'Strip view' });
  const params = new URL(currentPath(), 'http://web').searchParams;
  expect(params.get('pkg')).toBe('PKG-1');
  expect(params.get('focus')).toBe('GSB:0+000-3+000');
  expect(await screen.findByRole('button', { name: '5 km', pressed: true })).toBeInTheDocument();
  expect(document.querySelector('[data-focus="GSB"]')).toBeInTheDocument();
  expect(screen.getByText('Showing 0+000 – 5+000')).toBeInTheDocument();
});

test('each list can be saved as CSV', async () => {
  Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:1'), revokeObjectURL: vi.fn() });
  const names = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function save() {
    names.push(this.download);
  });
  await openStuck();
  const [idleButton, waitingButton] = screen.getAllByRole('button', { name: 'Export CSV' });
  fireEvent.click(idleButton);
  fireEvent.click(waitingButton);
  expect(names).toEqual(['PKG-1-idle.csv', 'PKG-1-waiting.csv']);
  const text = await readText(URL.createObjectURL.mock.calls[0][0]);
  expect(text.split('\r\n').slice(0, 2)).toEqual([
    'layer,next_layer,from,to,length_m,approved_on,days_idle',
    'GSB,WMM,0+000,3+000,3000,20 Sep 2026,72',
  ]);
});

test('empty lists say so', async () => {
  mockApi({
    ...sessionOf(makeUser('PM'), STRIP_PACKAGES),
    'GET /packages/1/stuck': [200, { ...STUCK, idle: [], waiting: [] }],
  });
  renderApp('/stuck');
  expect(await screen.findByText('No idle stretches')).toBeInTheDocument();
  expect(screen.getByText('Nothing waits too long')).toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: 'Export CSV' })[0]).toBeDisabled();
});

test('an error of the API is shown', async () => {
  mockApi({
    ...sessionOf(makeUser('PM'), STRIP_PACKAGES),
    'GET /packages/1/stuck': () => jsonResponse(500, { code: 'X', message: 'Broken', details: {} }),
  });
  renderApp('/stuck');
  expect(await screen.findByText('Broken')).toBeInTheDocument();
});

test('StripView frames the focused stretch on its layer', () => {
  render(
    <StripView
      layers={STRIP_LAYERS}
      bounds={{ from: 0, to: 20000 }}
      focus={{ layer: 'WMM', from: 10300, to: 10500 }}
      onSelect={() => {}}
    />,
  );
  expect(screen.getByRole('button', { name: '1 km', pressed: true })).toBeInTheDocument();
  expect(screen.getByText('Showing 9+900 – 10+900')).toBeInTheDocument();
  const frame = document.querySelector('[data-focus="WMM"]');
  const wmmRect = document.querySelector('[data-layer="WMM"] rect');
  expect(frame.getAttribute('y')).toBe(String(Number(wmmRect.getAttribute('y')) - 3));
  expect(Number(frame.getAttribute('width'))).toBeCloseTo(192, 5);
});
