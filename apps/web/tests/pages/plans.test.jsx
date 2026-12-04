import { toDateIST } from '@rfi/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { tokenStore } from '../../src/api/tokenStore.js';
import { readText } from '../../src/lib/files.js';
import { jsonResponse, makeUser, mockApi, renderApp, sessionOf } from '../helpers/renderApp.jsx';
import { bodyOf, LAYERS } from '../helpers/rfis.js';
import { STRIP_PACKAGES } from '../helpers/strip.js';
import { TEST_NOW } from '../setup.js';

const MONTH = toDateIST(TEST_NOW).slice(0, 7);
const CSV = [
  'package,layer,month,planned_km',
  'PKG-1,GSB,2026-07,1.5',
  'PKG-1,XYZ,2026-07,2',
  'PKG-1,WMM,2026-07,1',
].join('\n');

const PLAN_INVALID = () =>
  jsonResponse(422, {
    code: 'PLAN_INVALID',
    message: '1 errors. Nothing was saved.',
    details: { rows: [{ line: 3, errors: ["layer 'XYZ' does not exist"] }] },
  });

async function openPlans(changes = {}) {
  const fetchMock = mockApi({
    ...sessionOf(makeUser('PM'), STRIP_PACKAGES),
    'GET /layers': [200, { items: LAYERS }],
    'GET /plans': [
      200,
      {
        items: [
          {
            id: 1,
            package: { id: 1, code: 'PKG-1' },
            layer: { code: 'GSB', name: 'GSB layer', seq: 3 },
            month: MONTH,
            plannedKm: 1.25,
          },
        ],
      },
    ],
    'POST /plans/upload': [200, { inserted: 2, updated: 1, unchanged: 0 }],
    ...changes,
  });
  renderApp('/plans');
  await screen.findByLabelText('GSB planned km');
  return fetchMock;
}

const chooseFile = (text, name = 'plan.csv') =>
  fireEvent.change(screen.getByLabelText('Plan file'), {
    target: { files: [new File([text], name, { type: 'text/csv' })] },
  });

afterEach(() => {
  tokenStore.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('upload', () => {
  test('previews the rows of the file with their line numbers', async () => {
    await openPlans();
    chooseFile(CSV);
    const table = await screen.findByRole('table', { name: 'Rows of the file' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((row) => row.textContent)).toEqual([
      '2PKG-1GSB2026-071.5',
      '3PKG-1XYZ2026-072',
      '4PKG-1WMM2026-071',
    ]);
    expect(screen.getByText('plan.csv')).toBeInTheDocument();
  });

  test('PLAN_INVALID marks the bad line with the message of the API; nothing is saved', async () => {
    const fetchMock = await openPlans({ 'POST /plans/upload': PLAN_INVALID });
    chooseFile(CSV);
    fireEvent.click(await screen.findByRole('button', { name: 'Upload 3 rows' }));

    expect(await screen.findByText('Nothing was saved')).toBeInTheDocument();
    expect(
      screen.getByText('1 line has errors. Fix them and upload the file again.'),
    ).toBeInTheDocument();
    const bad = screen.getByText("layer 'XYZ' does not exist").closest('tr');
    expect(bad).toHaveAttribute('data-invalid', 'true');
    expect(within(bad).getAllByRole('cell')[0]).toHaveTextContent('3');
    const marked = document.querySelectorAll('tr[data-invalid]');
    expect(marked).toHaveLength(1);
    const body = bodyOf(fetchMock, 'POST', '/plans/upload');
    expect(body.get('file').name).toBe('plan.csv');
  });

  test('a fixed file is saved and says what changed', async () => {
    await openPlans();
    chooseFile(CSV.replace('XYZ', 'DBM'));
    fireEvent.click(await screen.findByRole('button', { name: 'Upload 3 rows' }));
    expect(await screen.findByText('2 inserted, 1 updated, 0 unchanged')).toBeInTheDocument();
  });

  test('problems of the file itself are shown before uploading', async () => {
    await openPlans({ 'POST /plans/upload': PLAN_INVALID });
    chooseFile('pkg;layer\n');
    expect(
      await screen.findByText('Line 1: the first line must be package,layer,month,planned_km'),
    ).toBeInTheDocument();
  });

  test('the template has the package, every layer and the month', async () => {
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:1'), revokeObjectURL: vi.fn() });
    const names = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function save() {
      names.push(this.download);
    });
    await openPlans();
    fireEvent.click(screen.getByRole('button', { name: 'Download template' }));
    expect(names).toEqual(['plan-template-PKG-1.csv']);
    const lines = (await readText(URL.createObjectURL.mock.calls[0][0])).trim().split('\r\n');
    expect(lines[0]).toBe('package,layer,month,planned_km');
    expect(lines.slice(1).map((line) => line.split(',')[1])).toEqual(
      LAYERS.map(({ code }) => code),
    );
    expect(lines[1]).toBe(`PKG-1,EMB,${MONTH},1.000`);
  });
});

describe('edit grid', () => {
  test('shows the plan of the month and sends the filled rows as JSON', async () => {
    const fetchMock = await openPlans();
    expect(screen.getByLabelText('GSB planned km')).toHaveValue(1.25);
    expect(screen.getByLabelText('EMB planned km')).toHaveValue(null);
    fireEvent.change(screen.getByLabelText('WMM planned km'), { target: { value: '2.5' } });
    fireEvent.click(screen.getByRole('button', { name: `Save ${MONTH}` }));

    expect(
      await screen.findByText('Plan saved: 2 inserted, 1 updated, 0 unchanged'),
    ).toBeInTheDocument();
    expect(JSON.parse(bodyOf(fetchMock, 'POST', '/plans/upload'))).toEqual({
      rows: [
        { package: 'PKG-1', layer: 'GSB', month: MONTH, plannedKm: '1.25' },
        { package: 'PKG-1', layer: 'WMM', month: MONTH, plannedKm: '2.5' },
      ],
    });
  });

  test('an error of a row is shown at its layer', async () => {
    await openPlans({
      'POST /plans/upload': () =>
        jsonResponse(422, {
          code: 'PLAN_INVALID',
          message: '1 errors. Nothing was saved.',
          details: { rows: [{ line: 2, errors: ['planned_km is too big'] }] },
        }),
    });
    fireEvent.change(screen.getByLabelText('WMM planned km'), { target: { value: '99999999' } });
    fireEvent.click(screen.getByRole('button', { name: `Save ${MONTH}` }));
    expect(await screen.findByText('planned_km is too big')).toBeInTheDocument();
    expect(screen.getByLabelText('WMM planned km')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('GSB planned km')).not.toHaveAttribute('aria-invalid');
  });

  test('another month loads its own plan', async () => {
    const fetchMock = await openPlans();
    fireEvent.change(screen.getByLabelText('Month'), { target: { value: '2027-01' } });
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => url.includes('month=2027-01'))).toBe(true),
    );
  });
});
