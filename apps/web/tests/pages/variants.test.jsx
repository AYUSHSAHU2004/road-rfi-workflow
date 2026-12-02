import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { tokenStore } from '../../src/api/tokenStore.js';
import { jsonResponse, makeUser, mockApi, renderApp, sessionOf } from '../helpers/renderApp.jsx';
import { answersFor, bodyOf, LAYERS, makeDraft, makeRfi } from '../helpers/rfis.js';
import { STRIP_PACKAGES } from '../helpers/strip.js';

const engineer = makeUser('ENGINEER', 'Ravi');

const approved = makeRfi({
  displayNo: 'PKG-1/GSB/0042',
  status: 'APPROVED',
  decidedAt: '2026-07-02T04:30:00.000Z',
  decidedBy: { id: 8, name: 'Asha' },
  version: 5,
  allowedActions: ['revoke'],
});
approved.revisionChain = [{ ...approved }];

const short = (id, displayNo, chFromLabel, chToLabel) => ({
  id,
  displayNo,
  chFromLabel,
  chToLabel,
});

const click = (name, within_ = screen) => fireEvent.click(within_.getByRole('button', { name }));
const dialog = () => screen.getByRole('dialog');
const type = (label, value) =>
  fireEvent.change(within(dialog()).getByLabelText(new RegExp(`^${label}`)), {
    target: { value },
  });

/** Opens the page of an RFI as engineer. */
async function openRfi(rfi, changes = {}) {
  const answers = { ...answersFor(rfi, engineer), ...changes };
  const fetchMock = mockApi(answers);
  renderApp(`/rfis/${rfi.id}`);
  await screen.findByRole('heading', { level: 1, name: rfi.displayNo });
  return { fetchMock, answers };
}

afterEach(() => {
  tokenStore.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('variant B: revoke', () => {
  test('needs the lab test and a reason, then names the RFIs now at risk', async () => {
    const { fetchMock, answers } = await openRfi(approved);
    answers['POST /rfis/42/revoke'] = () => {
      answers['GET /rfis/42'] = [200, { ...approved, status: 'REVOKED', allowedActions: [] }];
      return jsonResponse(200, {
        revoked: { ...approved, status: 'REVOKED' },
        approved: [],
        atRisk: [short(90, 'PKG-1/WMM/0007', '10+000', '10+500')],
      });
    };
    click('Revoke approval');
    click('Revoke approval', within(dialog()));
    expect(within(dialog()).getByText('Enter the lab test reference')).toBeInTheDocument();
    expect(within(dialog()).getByText('Write at least 5 characters')).toBeInTheDocument();
    type('Lab test reference', 'LAB-2026-117');
    type('Reason', 'Field density 92 %, below 98 %');
    click('Revoke approval', within(dialog()));

    expect(
      await screen.findByText('PKG-1/GSB/0042 revoked on 10+000 – 10+500'),
    ).toBeInTheDocument();
    expect(screen.getByText('Now at risk:')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'PKG-1/WMM/0007' })).toHaveAttribute(
      'href',
      '/rfis/90',
    );
    expect(JSON.parse(bodyOf(fetchMock, 'POST', '/rfis/42/revoke'))).toEqual({
      version: 5,
      labTestRef: 'LAB-2026-117',
      reason: 'Field density 92 %, below 98 %',
    });
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Actions' })).toBeNull());
  });

  test('a part is sent with its ends, and the parts still approved are listed', async () => {
    const { fetchMock, answers } = await openRfi(approved);
    answers['POST /rfis/42/revoke'] = () =>
      jsonResponse(200, {
        revoked: { ...approved, status: 'REVOKED', chFromLabel: '10+100', chToLabel: '10+300' },
        approved: [
          short(43, 'PKG-1/GSB/0042/R1', '10+000', '10+100'),
          short(44, 'PKG-1/GSB/0042/R2', '10+300', '10+500'),
        ],
        atRisk: [],
      });
    click('Revoke approval');
    fireEvent.click(within(dialog()).getByLabelText(/^Revoke only a part/));
    type('Lab test reference', 'LAB-118');
    type('Reason', 'Soft spot in the middle');
    type('From', '10+100');
    type('To', '10+600');
    expect(within(dialog()).getByText(/must lie within 10\+000/)).toBeInTheDocument();
    expect(within(dialog()).getByRole('button', { name: 'Revoke approval' })).toBeDisabled();
    type('To', '10+300');
    click('Revoke approval', within(dialog()));

    expect(await screen.findByText('Still approved:')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'PKG-1/GSB/0042/R2' })).toHaveAttribute(
      'href',
      '/rfis/44',
    );
    expect(screen.getByText('No work of the layers above is at risk.')).toBeInTheDocument();
    expect(JSON.parse(bodyOf(fetchMock, 'POST', '/rfis/42/revoke'))).toMatchObject({
      revokedFrom: '10+100',
      revokedTo: '10+300',
    });
  });

  test('the whole range as the part is sent without ends', async () => {
    const { fetchMock, answers } = await openRfi(approved);
    answers['POST /rfis/42/revoke'] = [200, { revoked: approved, approved: [], atRisk: [] }];
    click('Revoke approval');
    fireEvent.click(within(dialog()).getByLabelText(/^Revoke only a part/));
    type('Lab test reference', 'LAB-119');
    type('Reason', 'Whole stretch failed');
    click('Revoke approval', within(dialog()));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(JSON.parse(bodyOf(fetchMock, 'POST', '/rfis/42/revoke'))).not.toHaveProperty(
      'revokedFrom',
    );
  });

  test('a revoked RFI shows who revoked it, the lab test and the reason', async () => {
    await openRfi({
      ...approved,
      status: 'REVOKED',
      allowedActions: [],
      revokedAt: '2026-07-03T04:30:00.000Z',
      revokedBy: { id: 8, name: 'Asha' },
      revokeReason: 'Field density 92 %',
      labTestRef: 'LAB-2026-117',
    });
    expect(screen.getByText('Revoked', { selector: 'span *, span' })).toBeInTheDocument();
    expect(screen.getByText('Reason the approval was revoked')).toBeInTheDocument();
    expect(screen.getByText('Field density 92 %')).toBeInTheDocument();
    expect(screen.getByText('LAB-2026-117')).toBeInTheDocument();
    expect(screen.getByText(/03 Jul 2026.* by Asha/)).toBeInTheDocument();
  });

  test('an RFI at risk shows the badge and the banner with the reason', async () => {
    await openRfi(
      makeRfi({
        displayNo: 'PKG-1/WMM/0007',
        status: 'INSPECTED',
        atRisk: true,
        atRiskReason: 'GSB approval revoked on 10+000 to 10+500 (lab test LAB-117)',
        allowedActions: ['reject'],
      }),
    );
    expect(screen.getByText('At risk')).toBeInTheDocument();
    const banner = screen.getByText('At risk: a layer below was revoked').closest('[role]');
    expect(banner).toHaveTextContent('GSB approval revoked on 10+000 to 10+500 (lab test LAB-117)');
    expect(banner).toHaveTextContent('It can still be rejected.');
  });

  test('an RFI not at risk has no banner', async () => {
    await openRfi(approved);
    expect(screen.queryByText('At risk')).not.toBeInTheDocument();
    expect(screen.queryByText(/a layer below was revoked/)).not.toBeInTheDocument();
  });
});

describe('variant switches', () => {
  const VARIANTS = [
    { code: 'B', name: 'Revoked approval', description: 'Revoke after a lab test.', enabled: true },
    { code: 'D', name: 'Minimum length', description: 'At least 100 m.', enabled: false },
  ];

  test('the admin turns D on; the change is sent and the list loads again', async () => {
    let variants = VARIANTS;
    const fetchMock = mockApi({
      ...sessionOf(makeUser('ADMIN', 'Arjun'), STRIP_PACKAGES),
      'GET /layers': [200, { items: LAYERS }],
      'GET /variants': () => jsonResponse(200, { items: variants }),
      'PUT /admin/variants/D': () => {
        variants = [VARIANTS[0], { ...VARIANTS[1], enabled: true, updatedAt: null }];
        return jsonResponse(200, variants[1]);
      },
    });
    renderApp('/admin/variants');
    const d = await screen.findByRole('switch', { name: 'D — Minimum length' });
    expect(d).not.toBeChecked();
    expect(screen.getByRole('switch', { name: 'B — Revoked approval' })).toBeChecked();
    fireEvent.click(d);

    expect(await screen.findByText('Variant D on')).toBeInTheDocument();
    await waitFor(() => expect(d).toBeChecked());
    expect(JSON.parse(bodyOf(fetchMock, 'PUT', '/admin/variants/D'))).toEqual({ enabled: true });
  });
});

describe('live check of the stretch', () => {
  const answer = (result) => ({
    ...answersFor(makeDraft()),
    'GET /variants': [200, { items: [] }],
    'POST /rfis/check': ({ body }) => jsonResponse(200, result(JSON.parse(body))),
  });

  async function fill(from, to) {
    await screen.findByRole('option', { name: /^WMM/ });
    fireEvent.change(screen.getByLabelText(/^Layer/), { target: { value: 'WMM' } });
    fireEvent.change(screen.getByLabelText(/^From/), { target: { value: from } });
    fireEvent.change(screen.getByLabelText(/^To/), { target: { value: to } });
  }

  test('says what would be refused before the submit', async () => {
    const fetchMock = mockApi(
      answer(() => ({
        lengthM: 60,
        problems: [
          {
            code: 'RFI_TOO_SHORT',
            message: 'RFI must cover at least 100 m (this one is 60 m)',
            details: { minLengthM: 100, lengthM: 60 },
          },
        ],
        minimumLength: { minLengthM: 100, lengthM: 60, fillsGap: false },
      })),
    );
    renderApp('/rfis/new');
    await fill('10+000', '10+060');
    expect(await screen.findByText('This stretch would be refused')).toBeInTheDocument();
    expect(
      screen.getByText('RFI must cover at least 100 m (this one is 60 m)'),
    ).toBeInTheDocument();
    expect(JSON.parse(bodyOf(fetchMock, 'POST', '/rfis/check'))).toEqual({
      packageId: 1,
      layerCode: 'WMM',
      chFrom: '10+000',
      chTo: '10+060',
    });
  });

  test('a short stretch that fills a gap is allowed and says why', async () => {
    mockApi(
      answer(() => ({
        lengthM: 60,
        problems: [],
        minimumLength: { minLengthM: 100, lengthM: 60, fillsGap: true },
      })),
    );
    renderApp('/rfis/new');
    await fill('10+500', '10+560');
    expect(await screen.findByText('This stretch can be submitted.')).toBeInTheDocument();
    expect(screen.getByText(/Fills a 60 m gap between approved stretches/)).toBeInTheDocument();
  });

  test('without variant D only the layer and the overlap are checked', async () => {
    mockApi(answer(() => ({ lengthM: 1000, problems: [], minimumLength: null })));
    renderApp('/rfis/new');
    await fill('10+000', '11+000');
    expect(await screen.findByText('This stretch can be submitted.')).toBeInTheDocument();
    expect(screen.queryByText(/RFIs must cover at least/)).not.toBeInTheDocument();
  });

  test('a draft being edited sends its id', async () => {
    const fetchMock = mockApi(answer(() => ({ lengthM: 500, problems: [], minimumLength: null })));
    renderApp('/rfis/42/edit');
    expect(await screen.findByText('This stretch can be submitted.')).toBeInTheDocument();
    expect(JSON.parse(bodyOf(fetchMock, 'POST', '/rfis/check'))).toMatchObject({ rfiId: 42 });
  });
});
