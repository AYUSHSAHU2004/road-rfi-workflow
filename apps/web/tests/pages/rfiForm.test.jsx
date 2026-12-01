import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { tokenStore } from '../../src/api/tokenStore.js';
import {
  currentPath,
  jsonResponse,
  makeUser,
  mockApi,
  renderApp,
  sessionOf,
} from '../helpers/renderApp.jsx';
import { answersFor, bodyOf, makeDraft, makeFile, makeRfi, writesOf } from '../helpers/rfis.js';

const refusal =
  (status, code, message, details = {}) =>
  () =>
    jsonResponse(status, { code, message, details });

const LAYER_NOT_READY = refusal(422, 'LAYER_NOT_READY', 'GSB not approved on 10+500 to 10+700', {
  layer: 'GSB',
  missing: [{ from: 10500, to: 10700, fromLabel: '10+500', toLabel: '10+700' }],
});

const type = (label, value) =>
  fireEvent.change(screen.getByLabelText(new RegExp(`^${label}`)), { target: { value } });
const click = (name) => fireEvent.click(screen.getByRole('button', { name }));
const choose = (...files) =>
  fireEvent.change(screen.getByLabelText('Photos and reports'), { target: { files } });

/** Fills the form with a stretch of WMM. */
async function fillForm({ from = '10+000', to = '11+000' } = {}) {
  await screen.findByRole('option', { name: /^WMM/ });
  type('Layer', 'WMM');
  type('From', from);
  type('To', to);
  type('Description', 'Ready for inspection');
}

const wmm = { layer: { code: 'WMM', name: 'WMM layer', seq: 4 }, chFrom: 10000, chTo: 11000 };
const draft = makeDraft(wmm);
const submitted = makeRfi({ ...wmm, displayNo: 'PKG-1/WMM/0001', rfiNo: 'PKG-1/WMM/0001' });

/** Answers for creating and submitting; afterwards the API returns the submitted RFI. */
function newRfiAnswers(changes = {}) {
  const answers = {
    ...answersFor(draft),
    'POST /rfis': [201, draft],
    'PUT /rfis/42': [200, draft],
    'POST /rfis/42/submit': () => {
      answers['GET /rfis/42'] = [200, submitted];
      return jsonResponse(200, submitted);
    },
    'POST /rfis/42/attachments': [201, { items: [] }],
    ...changes,
  };
  return answers;
}

beforeEach(() => {
  Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:1'), revokeObjectURL: vi.fn() });
});
afterEach(() => {
  tokenStore.clear();
  vi.unstubAllGlobals();
});

describe('new RFI', () => {
  test('offers the packages with the selected one, and the layers in order', async () => {
    mockApi(newRfiAnswers());
    renderApp('/rfis/new?pkg=PKG-2');
    await screen.findByRole('option', { name: /^WMM/ });
    expect(screen.getByLabelText(/^Package \*/)).toHaveDisplayValue('PKG-2 – Section B');
    const layers = within(screen.getByLabelText(/^Layer/)).getAllByRole('option');
    expect(layers.map((option) => option.value)).toEqual([
      '',
      'EMB',
      'SG',
      'GSB',
      'WMM',
      'DBM',
      'BC',
    ]);
  });

  test('shows the length of the stretch and counts the description', async () => {
    mockApi(newRfiAnswers());
    renderApp('/rfis/new');
    await fillForm();
    expect(screen.getByText('1000 m')).toBeInTheDocument();
    expect(screen.getByText('20 of 2000 characters')).toBeInTheDocument();
  });

  test('"Save draft" only creates the draft and opens it', async () => {
    const fetchMock = mockApi(newRfiAnswers());
    renderApp('/rfis/new');
    await fillForm();
    click('Save draft');

    expect(await screen.findByRole('heading', { level: 1, name: 'Draft #42' })).toBeInTheDocument();
    expect(writesOf(fetchMock)).toEqual(['POST /rfis']);
    expect(JSON.parse(bodyOf(fetchMock, 'POST', '/rfis'))).toEqual({
      packageId: 1,
      layerCode: 'WMM',
      chFrom: '10+000',
      chTo: '11+000',
      description: 'Ready for inspection',
    });
    expect(screen.getByText('Draft #42 saved')).toBeInTheDocument();
  });

  test('"Save & submit" saves, uploads and then submits, and shows the number', async () => {
    const fetchMock = mockApi(newRfiAnswers());
    renderApp('/rfis/new');
    await fillForm();
    choose(makeFile('a.png', 'image/png'));
    click('Save & submit');

    expect(await screen.findByText('Submitted as PKG-1/WMM/0001')).toBeInTheDocument();
    expect(writesOf(fetchMock)).toEqual([
      'POST /rfis',
      'POST /rfis/42/attachments',
      'POST /rfis/42/submit',
    ]);
    expect(bodyOf(fetchMock, 'POST', '/rfis/42/attachments').getAll('files')[0].name).toBe('a.png');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'PKG-1/WMM/0001' }),
    ).toBeInTheDocument();
  });

  test('says what is missing without calling the API', async () => {
    const fetchMock = mockApi(newRfiAnswers());
    renderApp('/rfis/new');
    await screen.findByRole('option', { name: /^WMM/ });
    click('Save & submit');

    const messages = screen.getAllByRole('alert').map((alert) => alert.textContent);
    expect(messages).toEqual([
      'Choose a layer',
      'Enter the start',
      'Enter the end',
      'Describe what is ready for inspection',
    ]);
    expect(writesOf(fetchMock)).toEqual([]);
  });

  test('a reversed stretch is not sent', async () => {
    const fetchMock = mockApi(newRfiAnswers());
    renderApp('/rfis/new');
    await fillForm({ from: '11+000', to: '10+000' });
    click('Save draft');
    expect(screen.getByText('Must be after the start')).toBeInTheDocument();
    expect(writesOf(fetchMock)).toEqual([]);
  });

  test('files that the API would refuse stop the saving', async () => {
    mockApi(newRfiAnswers());
    renderApp('/rfis/new');
    await fillForm();
    choose(makeFile('virus.exe', 'application/x-msdownload'));
    expect(screen.getByText(/only JPEG, PNG or PDF/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save & submit' })).toBeDisabled();

    click('Remove virus.exe');
    expect(screen.getByRole('button', { name: 'Save & submit' })).toBeEnabled();
  });

  test('shows previews of pictures only', async () => {
    mockApi(newRfiAnswers());
    renderApp('/rfis/new');
    await fillForm();
    choose(makeFile('a.png', 'image/png'), makeFile('b.pdf', 'application/pdf'));
    const list = screen.getByRole('list', { name: 'Selected files' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(list.querySelectorAll('img')).toHaveLength(1);
  });
});

describe('refusals', () => {
  test('LAYER_NOT_READY shows the message and the missing part in red', async () => {
    const fetchMock = mockApi(newRfiAnswers({ 'POST /rfis/42/submit': LAYER_NOT_READY }));
    renderApp('/rfis/new');
    await fillForm();
    click('Save & submit');

    const alert = await screen.findByText('GSB not approved on 10+500 to 10+700');
    expect(alert.closest('[role=alert]')).toBeInTheDocument();
    const strip = screen.getByRole('img', { name: /GSB on 10\+000 to 11\+000/ });
    const parts = [...strip.querySelectorAll('rect')].map((rect) => [
      rect.dataset.status,
      Number(rect.getAttribute('x')),
      Number(rect.getAttribute('width')),
    ]);
    expect(parts).toEqual([
      ['approved', 0, 500],
      ['missing', 500, 200],
      ['approved', 700, 300],
    ]);
    expect(strip.querySelector('[data-status=missing]')).toHaveClass('fill-status-rejected');
    ['10+000', '10+500', '10+700', '11+000'].forEach((label) =>
      expect(screen.getByText(label)).toBeInTheDocument(),
    );

    // The draft exists: the next save must change it instead of creating a second one.
    expect(currentPath()).toBe('/rfis/42/edit?pkg=PKG-1');
    expect(screen.getByLabelText(/^To/)).toHaveValue('11+000');
    expect(writesOf(fetchMock)).toEqual(['POST /rfis', 'POST /rfis/42/submit']);
  });

  test('after changing the stretch the refusal is gone and it can be submitted', async () => {
    const answers = newRfiAnswers();
    const { 'POST /rfis/42/submit': accept } = answers;
    answers['POST /rfis/42/submit'] = LAYER_NOT_READY;
    const fetchMock = mockApi(answers);
    renderApp('/rfis/new');
    await fillForm();
    click('Save & submit');
    await screen.findByText('GSB not approved on 10+500 to 10+700');

    type('To', '10+500');
    expect(screen.queryByText('GSB not approved on 10+500 to 10+700')).not.toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /GSB/ })).not.toBeInTheDocument();
    answers['POST /rfis/42/submit'] = accept;
    click('Save & submit');
    expect(await screen.findByText('Submitted as PKG-1/WMM/0001')).toBeInTheDocument();
    expect(writesOf(fetchMock).slice(2)).toEqual(['PUT /rfis/42', 'POST /rfis/42/submit']);
    expect(JSON.parse(bodyOf(fetchMock, 'PUT', '/rfis/42')).chTo).toBe('10+500');
  });

  test('OVERLAP links to the RFIs that are in the way', async () => {
    const conflict = {
      id: 9,
      displayNo: 'PKG-1/WMM/0009',
      status: 'SUBMITTED',
      from: 10400,
      to: 10600,
      fromLabel: '10+400',
      toLabel: '10+600',
    };
    mockApi(
      newRfiAnswers({
        'POST /rfis/42/submit': refusal(409, 'OVERLAP', 'Overlaps with PKG-1/WMM/0009', {
          conflicts: [conflict],
        }),
      }),
    );
    renderApp('/rfis/new');
    await fillForm();
    click('Save & submit');
    expect(await screen.findByText('Overlaps with PKG-1/WMM/0009')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'PKG-1/WMM/0009' })).toHaveAttribute('href', '/rfis/9');
    expect(screen.getByText(/10\+400 – 10\+600/)).toBeInTheDocument();
  });

  test.each([
    ['the start', { from: '10+000', to: '11+000' }, 'From', 20000],
    ['the end', { from: '19+000', to: '21+000' }, 'To', 0],
  ])('OUT_OF_PACKAGE is shown at %s', async (_name, stretch, label, startCh) => {
    const answers = newRfiAnswers({
      'POST /rfis': refusal(422, 'OUT_OF_PACKAGE', 'Outside PKG-1'),
    });
    const pkg = { id: 1, code: 'PKG-1', name: 'Section A', startCh, endCh: 20000 + startCh };
    mockApi({ ...answers, ...sessionOf(makeUser('CONTRACTOR'), [pkg]) });
    renderApp('/rfis/new');
    await fillForm(stretch);
    click('Save draft');
    expect(await screen.findByText('Outside PKG-1')).toBeInTheDocument();
    expect(screen.getByLabelText(new RegExp(`^${label}`))).toHaveAccessibleDescription(
      'Outside PKG-1',
    );
  });

  test('VALIDATION_ERROR is shown at its field', async () => {
    const fields = [{ field: 'description', message: 'too long' }];
    mockApi(newRfiAnswers({ 'POST /rfis': refusal(400, 'VALIDATION_ERROR', 'Check', { fields }) }));
    renderApp('/rfis/new');
    await fillForm();
    click('Save draft');
    expect(await screen.findByText('too long')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Description/)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('button', { name: 'Save draft' })).toBeEnabled();
  });

  test('any other error is shown above the form', async () => {
    mockApi(newRfiAnswers({ 'POST /rfis': refusal(403, 'FORBIDDEN', 'Not your package') }));
    renderApp('/rfis/new');
    await fillForm();
    click('Save draft');
    expect(await screen.findByText('Not your package')).toBeInTheDocument();
  });
});

describe('edit RFI', () => {
  test('saves the changes, uploads the chosen files and then submits', async () => {
    const fetchMock = mockApi(
      newRfiAnswers({
        'GET /rfis/42/attachments': [200, { items: [], canUpload: true }],
      }),
    );
    renderApp('/rfis/42/edit');
    await screen.findByRole('option', { name: /^WMM/ });
    expect(screen.getByLabelText(/^Layer/)).toHaveValue('WMM');
    expect(screen.getByLabelText(/^From/)).toHaveValue('10+000');
    await screen.findByLabelText('Photos and reports');
    choose(makeFile('b.pdf', 'application/pdf'));
    expect(screen.queryByRole('button', { name: 'Upload' })).not.toBeInTheDocument();
    click('Save & submit');

    expect(await screen.findByText('Submitted as PKG-1/WMM/0001')).toBeInTheDocument();
    expect(writesOf(fetchMock)).toEqual([
      'PUT /rfis/42',
      'POST /rfis/42/attachments',
      'POST /rfis/42/submit',
    ]);
  });

  test('a revision keeps package and layer and shows the reason of the engineer', async () => {
    const source = makeRfi({ id: 41, status: 'REJECTED', rejectReason: 'Too much moisture' });
    const revision = makeDraft({
      rfiNo: 'PKG-1/GSB/0042',
      displayNo: 'PKG-1/GSB/0042/R1',
      revision: 1,
      parentRfiId: 41,
    });
    mockApi({ ...answersFor(revision), 'GET /rfis/41': [200, source] });
    renderApp('/rfis/42/edit');
    expect(await screen.findByText('Too much moisture')).toBeInTheDocument();
    expect(
      screen.getByText('Revision R1 of PKG-1/GSB/0042 — fix the issue and submit again.'),
    ).toBeInTheDocument();
    expect(screen.getByText(/Engineer's reason:/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Package \*/)).toBeDisabled();
    expect(screen.getByLabelText(/^Layer/)).toBeDisabled();
  });

  test('only drafts can be edited', async () => {
    mockApi(answersFor(submitted));
    renderApp('/rfis/42/edit');
    expect(await screen.findByText('Only drafts can be edited')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save draft' })).not.toBeInTheDocument();
  });

  test('an RFI that does not exist is not found', async () => {
    mockApi({ ...answersFor(draft), 'GET /rfis/42': refusal(404, 'RFI_NOT_FOUND', 'x') });
    renderApp('/rfis/42/edit');
    expect(await screen.findByText('RFI not found')).toBeInTheDocument();
  });
});

describe('unsaved changes', () => {
  const leave = () => fireEvent.click(screen.getByRole('link', { name: 'My RFIs' }));

  test('asks before leaving, and stays or leaves as answered', async () => {
    mockApi(newRfiAnswers());
    renderApp('/rfis/new');
    await fillForm();
    leave();
    const dialog = await screen.findByRole('dialog', { name: 'Leave without saving?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.getByLabelText(/^Description/)).toHaveValue('Ready for inspection');

    leave();
    click('Leave');
    expect(await screen.findByRole('heading', { level: 1, name: 'My RFIs' })).toBeInTheDocument();
  });

  test('does not ask when nothing was entered', async () => {
    mockApi(newRfiAnswers());
    renderApp('/rfis/new');
    await screen.findByRole('option', { name: /^WMM/ });
    leave();
    expect(await screen.findByRole('heading', { level: 1, name: 'My RFIs' })).toBeInTheDocument();
  });

  test('the browser warns before closing only while there are changes', async () => {
    mockApi(newRfiAnswers());
    renderApp('/rfis/new');
    await screen.findByRole('option', { name: /^WMM/ });
    const isWarned = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    expect(isWarned()).toBe(false);
    type('Description', 'x');
    expect(isWarned()).toBe(true);
  });

  test('changing the package switcher keeps what was entered', async () => {
    mockApi(newRfiAnswers());
    renderApp('/rfis/new');
    await fillForm();
    fireEvent.change(screen.getByLabelText('Package'), { target: { value: 'PKG-2' } });
    await waitFor(() => expect(currentPath()).toBe('/rfis/new?pkg=PKG-2'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/^Package \*/)).toHaveDisplayValue('PKG-1 – Section A');
    expect(screen.getByLabelText(/^Description/)).toHaveValue('Ready for inspection');
  });
});
