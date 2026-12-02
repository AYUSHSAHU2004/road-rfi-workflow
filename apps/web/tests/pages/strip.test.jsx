import { toDateIST } from '@rfi/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { tokenStore } from '../../src/api/tokenStore.js';
import { buildExportSvg, svgToPng } from '../../src/components/strip/exportPng.jsx';
import { STRIP_STYLES } from '../../src/components/strip/stripStatus.js';
import {
  currentPath,
  jsonResponse,
  makeUser,
  mockApi,
  renderApp,
  sessionOf,
} from '../helpers/renderApp.jsx';
import { LAYERS, makeRfi } from '../helpers/rfis.js';
import { STRIP_LAYERS, STRIP_PACKAGES } from '../helpers/strip.js';

const approved = makeRfi({
  status: 'APPROVED',
  decidedAt: '2026-11-20T06:00:00.000Z',
  assignedEngineer: { id: 8, name: 'Ravi Kumar' },
});

async function openStrip(role = 'CONTRACTOR') {
  const fetchMock = mockApi({
    ...sessionOf(makeUser(role), STRIP_PACKAGES),
    'GET /layers': [200, { items: LAYERS }],
    'GET /packages/1/strip': [200, { packageId: 1, layers: STRIP_LAYERS }],
    'GET /packages/1/strip/rfis': [200, { items: [approved] }],
  });
  renderApp('/strip');
  await screen.findByRole('button', { name: /^GSB · 10\+000 – 10\+500/ });
  return fetchMock;
}

const panel = () => screen.getByRole('dialog');

afterEach(() => {
  tokenStore.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('a segment opens the panel with its layer, range and RFIs', async () => {
  const fetchMock = await openStrip();
  fireEvent.click(screen.getByRole('button', { name: /^GSB · 10\+000 – 10\+500/ }));

  expect(within(panel()).getByRole('heading', { name: 'GSB · 10+000 – 10+500' })).toHaveFocus();
  expect(within(panel()).getByText('500 m')).toBeInTheDocument();
  const rfis = within(await within(panel()).findByRole('list', { name: 'RFIs' }));
  expect(rfis.getByRole('link', { name: 'PKG-1/GSB/0042' })).toHaveAttribute('href', '/rfis/42');
  expect(rfis.getByText('Approved')).toBeInTheDocument();
  expect(rfis.getByText(/Decided 20 Nov 2026 · Engineer Ravi Kumar/)).toBeInTheDocument();

  const [url] = fetchMock.mock.calls.find(([u]) => u.includes('/strip/rfis'));
  const query = Object.fromEntries(new URL(url, 'http://web').searchParams);
  expect(query).toEqual({ layer: 'GSB', from: '10+000', to: '10+500' });

  fireEvent.keyDown(panel(), { key: 'Escape' });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('a stretch not started says where the layer below is approved, and raises an RFI there', async () => {
  await openStrip();
  fireEvent.click(screen.getByRole('button', { name: /^WMM · 10\+500 – 20\+000/ }));
  expect(within(panel()).getByText('GSB is approved on:')).toBeInTheDocument();
  const raise = within(panel()).getByRole('link', { name: 'Raise RFI here' });
  expect(raise).toHaveAttribute('href', '/rfis/new?pkg=PKG-1&layer=WMM&from=10%2B700&to=11%2B000');

  fireEvent.click(raise);
  expect(await screen.findByRole('heading', { level: 1, name: 'New RFI' })).toBeInTheDocument();
  await screen.findByRole('option', { name: /^WMM/ });
  expect(screen.getByLabelText(/^Layer/)).toHaveValue('WMM');
  expect(screen.getByLabelText(/^From/)).toHaveValue('10+700');
  expect(screen.getByLabelText(/^To/)).toHaveValue('11+000');
  expect(currentPath()).toContain('/rfis/new');
});

test('where nothing below is approved, there is nothing to raise', async () => {
  await openStrip();
  fireEvent.click(screen.getByRole('button', { name: /^BC · 5\+000 – 20\+000/ }));
  expect(
    within(panel()).getByText('DBM is not approved anywhere on this stretch yet.'),
  ).toBeInTheDocument();
  expect(within(panel()).queryByRole('link', { name: 'Raise RFI here' })).not.toBeInTheDocument();
});

test('the bottom layer needs nothing below', async () => {
  await openStrip();
  fireEvent.click(screen.getByRole('button', { name: /^SG · 12\+000/ }));
  expect(within(panel()).getByText('EMB is approved on:')).toBeInTheDocument();
  expect(within(panel()).getAllByRole('link', { name: 'Raise RFI here' })).toHaveLength(1);
});

test('only contractors may raise an RFI', async () => {
  await openStrip('ENGINEER');
  fireEvent.click(screen.getByRole('button', { name: /^WMM · 10\+500 – 20\+000/ }));
  expect(within(panel()).getByText('10+700 – 11+000')).toBeInTheDocument();
  expect(within(panel()).queryByRole('link', { name: 'Raise RFI here' })).not.toBeInTheDocument();
});

test('highlight keeps one status', async () => {
  await openStrip();
  fireEvent.change(screen.getByLabelText('Highlight'), { target: { value: 'REJECTED' } });
  expect(screen.getByRole('button', { name: /^WMM · 10\+300/ })).toHaveAttribute(
    'fill-opacity',
    '1',
  );
  expect(screen.getByRole('button', { name: /^EMB/ })).toHaveAttribute('fill-opacity', '0.15');
});

describe('export', () => {
  const rows = [...STRIP_LAYERS].reverse();

  test('the picture has the title, the layer codes and the colours', () => {
    const { markup, width, height } = buildExportSvg({
      rows,
      bounds: { from: 0, to: 20000 },
      title: 'PKG-1 strip view, 2026-12-02',
    });
    expect([width, height]).toEqual([1600, 360]);
    const svg = new DOMParser().parseFromString(markup, 'image/svg+xml');
    const texts = [...svg.querySelectorAll('text')].map((text) => text.textContent);
    expect(texts).toEqual(
      expect.arrayContaining([
        'PKG-1 strip view, 2026-12-02',
        'BC',
        'EMB',
        '10+000',
        'Not started',
      ]),
    );
    const fills = new Set(
      [...svg.querySelectorAll('rect[data-status]')].map((r) => r.getAttribute('fill')),
    );
    const shown = STRIP_LAYERS.flatMap(({ segments }) => segments.map(({ status }) => status));
    expect(fills).toEqual(new Set(shown.map((status) => STRIP_STYLES[status].fill)));
    // The hatch of AT_RISK travels with the picture.
    expect(svg.querySelector('pattern#strip-at-risk')).not.toBeNull();
    expect(svg.querySelector('[tabindex]')).toBeNull();
  });

  /** A canvas and an image that work without drawing. */
  function mockCanvas() {
    const context = { scale: vi.fn(), drawImage: vi.fn() };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function toBlob(done, type) {
      context.size = [this.width, this.height];
      done(new Blob(['png'], { type }));
    });
    vi.stubGlobal(
      'Image',
      class {
        set src(value) {
          this.source = value;
          setTimeout(() => this.onload());
        }
      },
    );
    return context;
  }

  test('svgToPng draws the SVG twice as large and makes a PNG', async () => {
    const context = mockCanvas();
    const blob = await svgToPng({
      markup: '<svg xmlns="http://www.w3.org/2000/svg"/>',
      width: 100,
      height: 50,
    });
    expect(blob.type).toBe('image/png');
    expect(context.scale).toHaveBeenCalledWith(2, 2);
    expect(context.size).toEqual([200, 100]);
    const [image, x, y, w, h] = context.drawImage.mock.calls[0];
    expect(image.source).toMatch(/^data:image\/svg\+xml;charset=utf-8,%3Csvg/);
    expect([x, y, w, h]).toEqual([0, 0, 100, 50]);
  });

  test('"Export PNG" downloads the picture with the package and day in its name', async () => {
    mockCanvas();
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:1'), revokeObjectURL: vi.fn() });
    const saved = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function save() {
      saved.push(this.download);
    });
    await openStrip();
    fireEvent.click(screen.getByRole('button', { name: 'Export PNG' }));
    await waitFor(() => expect(saved).toEqual([`PKG-1-strip-${toDateIST(new Date())}.png`]));
    expect(URL.createObjectURL.mock.calls[0][0].type).toBe('image/png');
  });

  test('a failed export says so', async () => {
    mockCanvas();
    vi.stubGlobal(
      'Image',
      class {
        set src(_value) {
          setTimeout(() => this.onerror());
        }
      },
    );
    await openStrip();
    fireEvent.click(screen.getByRole('button', { name: 'Export PNG' }));
    expect(
      await screen.findByText('The picture of the strip could not be drawn'),
    ).toBeInTheDocument();
  });
});

test('an error of the API is shown', async () => {
  mockApi({
    ...sessionOf(makeUser('PM'), STRIP_PACKAGES),
    'GET /packages/1/strip': () =>
      jsonResponse(500, { code: 'INTERNAL_ERROR', message: 'Broken', details: {} }),
  });
  renderApp('/strip');
  expect(await screen.findByText('Broken')).toBeInTheDocument();
});
