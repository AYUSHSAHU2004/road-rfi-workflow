import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { tokenStore } from '../../src/api/tokenStore.js';
import { currentPath, jsonResponse, makeUser, mockApi, renderApp } from '../helpers/renderApp.jsx';
import { answersFor, bodyOf, makeDraft, makeFile, makeRfi, writesOf } from '../helpers/rfis.js';

const refusal =
  (status, code, message, details = {}) =>
  () =>
    jsonResponse(status, { code, message, details });

/** Opens the page of an RFI with changed answers. */
async function openRfi(rfi, changes = {}, user = makeUser('CONTRACTOR')) {
  const answers = { ...answersFor(rfi, user), ...changes };
  const fetchMock = mockApi(answers);
  renderApp(`/rfis/${rfi.id}`);
  await screen.findByRole('heading', { level: 1, name: rfi.displayNo });
  return { fetchMock, answers };
}

const click = (name) => fireEvent.click(screen.getByRole('button', { name }));
const actionNames = () => {
  const group = screen.queryByRole('group', { name: 'Actions' });
  return group ? [...group.children].map((element) => element.textContent) : [];
};
const card = (name) => screen.getByRole('region', { name });

afterEach(() => {
  tokenStore.clear();
  vi.unstubAllGlobals();
});

describe('header and details', () => {
  test('shows what the RFI is about', async () => {
    const rfi = makeRfi({
      status: 'REJECTED',
      inspectionNotes: 'Checked at 3 points',
      rejectReason: 'Too much moisture',
      decidedAt: '2026-07-02T04:30:00.000Z',
      decidedBy: { id: 8, name: 'Asha' },
    });
    await openRfi(rfi);
    expect(screen.getByText('10+000 – 10+500')).toBeInTheDocument();
    expect(screen.getByText('500 m')).toBeInTheDocument();
    expect(screen.getByText(/^Raised by Test User on .*10:00/)).toBeInTheDocument();
    const details = within(card('Details'));
    expect(details.getByText('Rolled and tested')).toBeInTheDocument();
    expect(details.getByText('Checked at 3 points')).toBeInTheDocument();
    expect(details.getByRole('alert')).toHaveTextContent('Too much moisture');
    expect(details.getByText(/by Asha/)).toBeInTheDocument();
    expect(details.queryByText('Site visit')).not.toBeInTheDocument();
  });

  test('an RFI that cannot be seen is not found', async () => {
    mockApi({ ...answersFor(makeRfi()), 'GET /rfis/42': refusal(404, 'RFI_NOT_FOUND', 'x') });
    renderApp('/rfis/42');
    expect(await screen.findByText('RFI not found')).toBeInTheDocument();
  });

  test('a server error is shown as it is, not as "not found"', async () => {
    mockApi({
      ...answersFor(makeRfi()),
      'GET /rfis/42': refusal(500, 'INTERNAL_ERROR', 'Try later'),
    });
    renderApp('/rfis/42');
    expect(await screen.findByText('Try later')).toBeInTheDocument();
    expect(screen.queryByText('RFI not found')).not.toBeInTheDocument();
  });
});

describe('actions', () => {
  test.each([
    [
      ['edit', 'delete', 'submit'],
      ['Submit', 'Edit', 'Delete'],
    ],
    [['resubmit'], ['Resubmit']],
    [['edit'], ['Edit']],
    [[], []],
  ])('for %j there are exactly the buttons %j', async (allowedActions, buttons) => {
    await openRfi(makeRfi({ allowedActions }));
    expect(actionNames()).toEqual(buttons);
  });

  test('Submit shows the number, and the page afterwards', async () => {
    const { fetchMock, answers } = await openRfi(makeDraft());
    let finish;
    answers['POST /rfis/42/submit'] = () =>
      new Promise((resolve) => {
        finish = () => resolve(jsonResponse(200, makeRfi()));
      });
    click('Submit');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Submit' })).toBeDisabled());
    answers['GET /rfis/42'] = [200, makeRfi()];
    finish();
    expect(await screen.findByText('Submitted as PKG-1/GSB/0042')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'PKG-1/GSB/0042' })).toBeInTheDocument();
    expect(actionNames()).toEqual([]);
    expect(writesOf(fetchMock)).toEqual(['POST /rfis/42/submit']);
  });

  test('a refused submit shows the missing part', async () => {
    await openRfi(makeDraft(), {
      'POST /rfis/42/submit': refusal(
        422,
        'LAYER_NOT_READY',
        'SG not approved on 10+000 to 10+100',
        {
          layer: 'SG',
          missing: [{ from: 10000, to: 10100 }],
        },
      ),
    });
    click('Submit');
    expect(await screen.findByText('SG not approved on 10+000 to 10+100')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /SG on 10\+000 to 10\+500/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Submit' })).toBeEnabled();
  });

  test('Delete asks first, then leads to the list', async () => {
    const { fetchMock, answers } = await openRfi(makeDraft());
    answers['DELETE /rfis/42'] = () => {
      answers['GET /rfis/42'] = refusal(404, 'RFI_NOT_FOUND', 'x');
      return jsonResponse(204, null);
    };
    click('Delete');
    expect(writesOf(fetchMock)).toEqual([]);
    const dialog = screen.getByRole('dialog', { name: 'Delete draft' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'My RFIs' })).toBeInTheDocument();
    expect(screen.getByText('Draft #42 deleted')).toBeInTheDocument();

    // The deleted RFI must not be asked for again.
    await screen.findByRole('table', { name: 'RFIs' });
    const urls = fetchMock.mock.calls.map(([url, options]) => `${options.method} ${url}`);
    const afterDelete = urls.slice(urls.indexOf('DELETE /api/v1/rfis/42') + 1);
    expect(afterDelete.filter((call) => call.includes('/rfis/42'))).toEqual([]);
  });

  test('a delete that fails says why and stays', async () => {
    await openRfi(makeDraft(), {
      'DELETE /rfis/42': refusal(409, 'NOT_EDITABLE', 'Only drafts can be deleted'),
    });
    click('Delete');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('Only drafts can be deleted')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('Resubmit creates the revision and opens its form with the reason', async () => {
    const rejected = makeRfi({
      status: 'REJECTED',
      rejectReason: 'Too much moisture',
      allowedActions: ['resubmit'],
      version: 5,
    });
    const revision = makeDraft({
      id: 43,
      rfiNo: 'PKG-1/GSB/0042',
      displayNo: 'PKG-1/GSB/0042/R1',
      revision: 1,
      parentRfiId: 42,
    });
    const { fetchMock, answers } = await openRfi(rejected, {
      'GET /rfis/43': [200, revision],
      'GET /rfis/43/attachments': [200, { items: [], canUpload: true }],
    });
    answers['POST /rfis/42/resubmit'] = () => {
      answers['GET /rfis/42'] = [200, { ...rejected, allowedActions: [] }];
      return jsonResponse(201, revision);
    };
    click('Resubmit');
    expect(
      await screen.findByText('Revision R1 of PKG-1/GSB/0042 — fix the issue and submit again.'),
    ).toBeInTheDocument();
    expect(await screen.findByText('Too much moisture')).toBeInTheDocument();
    expect(currentPath()).toBe('/rfis/43/edit?pkg=PKG-1');
    expect(JSON.parse(bodyOf(fetchMock, 'POST', '/rfis/42/resubmit'))).toEqual({ version: 5 });
  });

  test('when somebody else was faster, the latest can be loaded', async () => {
    const rejected = makeRfi({ status: 'REJECTED', allowedActions: ['resubmit'] });
    const { answers } = await openRfi(rejected, {
      'POST /rfis/42/resubmit': refusal(409, 'STALE_RFI', 'This RFI has changed'),
    });
    click('Resubmit');
    expect(await screen.findByText('This RFI has changed')).toBeInTheDocument();
    answers['GET /rfis/42'] = [200, { ...rejected, allowedActions: [] }];
    click('Refresh');
    await waitFor(() => expect(actionNames()).toEqual([]));
    expect(screen.queryByText('This RFI has changed')).not.toBeInTheDocument();
  });
});

describe('revisions', () => {
  const short = (id, revision, status) =>
    makeRfi({ id, revision, status, displayNo: `PKG-1/GSB/0042/R${revision}` });
  const revisionChain = [short(41, 0, 'REJECTED'), short(42, 1, 'REJECTED'), short(43, 2, 'DRAFT')];

  test('are links, the current one highlighted', async () => {
    await openRfi(makeRfi({ revision: 1, status: 'REJECTED', revisionChain }));
    const links = within(card('Revisions')).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/rfis/41',
      '/rfis/42',
      '/rfis/43',
    ]);
    expect(links.map((link) => link.getAttribute('aria-current'))).toEqual([null, 'true', null]);
    expect(links[0]).toHaveTextContent(/^R0.*Rejected$/);
    expect(links[1]).toHaveClass('border-brand-600');
    expect(links[2]).toHaveTextContent(/^R2.*Draft$/);
  });

  test.each([
    ['PARTLY_APPROVED', 'Split from'],
    ['REJECTED', 'New try of'],
  ])('a parent that is %s is named with "%s"', async (status, text) => {
    const parent = { ...short(41, 0, status), displayNo: 'PKG-1/GSB/0042' };
    await openRfi(
      makeRfi({ displayNo: 'PKG-1/GSB/0042/R1', parent, parentRfiId: 41, revisionChain }),
    );
    const revisions = within(card('Revisions'));
    expect(revisions.getByText(new RegExp(text))).toBeInTheDocument();
    expect(revisions.getByRole('link', { name: 'PKG-1/GSB/0042' })).toHaveAttribute(
      'href',
      '/rfis/41',
    );
  });

  test('a draft without a number has none', async () => {
    await openRfi(makeDraft());
    expect(screen.queryByRole('region', { name: 'Revisions' })).not.toBeInTheDocument();
  });
});

describe('attachments', () => {
  const makeItem = (id, originalName, uploaderId) => ({
    id,
    originalName,
    mime: 'application/pdf',
    sizeBytes: 2048,
    uploadedBy: { id: uploaderId, name: `User ${uploaderId}` },
    uploadedAt: '2026-07-01T04:30:00.000Z',
  });
  const items = [makeItem(1, 'mine.pdf', 7), makeItem(2, 'other.pdf', 8)];
  const withFiles = (canUpload) => ({
    'GET /rfis/42/attachments': [200, { items, canUpload }],
  });

  test('are downloaded with the login, under their name', async () => {
    const createObjectURL = vi.fn(() => 'blob:1');
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    const save = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const { fetchMock } = await openRfi(makeRfi(), {
      ...withFiles(false),
      'GET /attachments/2/download': () => new Response('content', { status: 200 }),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'other.pdf' }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save.mock.contexts[0].download).toBe('other.pdf');
    expect(createObjectURL.mock.calls[0][0].size).toBe('content'.length);
    const [, options] = fetchMock.mock.calls.find(([url]) => url.endsWith('/download'));
    expect(options.headers.Authorization).toBe('Bearer token');
    save.mockRestore();
  });

  test('a download that fails says why', async () => {
    await openRfi(makeRfi(), {
      ...withFiles(false),
      'GET /attachments/1/download': refusal(404, 'ATTACHMENT_NOT_FOUND', 'File not found'),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'mine.pdf' }));
    expect(await screen.findByText('File not found')).toBeInTheDocument();
  });

  test('nothing can be added or deleted when the API does not allow it', async () => {
    await openRfi(makeRfi(), withFiles(false));
    await screen.findByText('mine.pdf');
    expect(screen.queryByLabelText('Photos and reports')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Delete/ })).not.toBeInTheDocument();
  });

  test('files are uploaded and the list is loaded again', async () => {
    const { fetchMock, answers } = await openRfi(makeRfi(), {
      'GET /rfis/42/attachments': [200, { items: [], canUpload: true }],
    });
    expect(await screen.findByText('No files yet.')).toBeInTheDocument();
    const files = [makeFile('a.pdf', 'application/pdf'), makeFile('b.pdf', 'application/pdf')];
    fireEvent.change(screen.getByLabelText('Photos and reports'), { target: { files } });
    answers['POST /rfis/42/attachments'] = () => {
      Object.assign(answers, withFiles(true));
      return jsonResponse(201, { items });
    };
    click('Upload');
    expect(await screen.findByText('Files uploaded')).toBeInTheDocument();
    expect(screen.getByText('mine.pdf')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Selected files' })).not.toBeInTheDocument();
    expect(bodyOf(fetchMock, 'POST', '/rfis/42/attachments').getAll('files')).toHaveLength(2);
  });

  test('a refused upload keeps the chosen files', async () => {
    await openRfi(makeRfi(), {
      ...withFiles(true),
      'POST /rfis/42/attachments': refusal(400, 'FILE_TYPE', 'The content is not a PDF'),
    });
    const files = [makeFile('a.pdf', 'application/pdf')];
    fireEvent.change(await screen.findByLabelText('Photos and reports'), { target: { files } });
    click('Upload');
    expect(await screen.findByText('The content is not a PDF')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Selected files' })).toBeInTheDocument();
  });

  test('only own files can be deleted, after asking', async () => {
    const { fetchMock, answers } = await openRfi(makeRfi(), withFiles(true));
    await screen.findByText('mine.pdf');
    expect(screen.queryByRole('button', { name: 'Delete other.pdf' })).not.toBeInTheDocument();
    answers['DELETE /attachments/1'] = () => {
      answers['GET /rfis/42/attachments'] = [200, { items: [items[1]], canUpload: true }];
      return jsonResponse(204, null);
    };
    click('Delete mine.pdf');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('mine.pdf deleted')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'mine.pdf' })).not.toBeInTheDocument();
    expect(writesOf(fetchMock)).toEqual(['DELETE /attachments/1']);
  });
});

test('the history shows who did what and when', async () => {
  const entry = (id, changes) => ({
    id,
    action: 'UPDATE',
    field: null,
    oldValue: null,
    newValue: null,
    actor: { id: 7, name: 'Suresh' },
    requestId: null,
    at: '2026-07-01T04:30:00.000Z',
    ...changes,
  });
  const items = [
    entry(4, {
      action: 'STATUS_CHANGE',
      field: 'status',
      oldValue: 'DRAFT',
      newValue: 'SUBMITTED',
    }),
    entry(3, { field: 'assigned_engineer_id', newValue: 8 }),
    entry(2, { field: 'ch_to', oldValue: 11000, newValue: 10500 }),
    entry(1, { action: 'CREATE', actor: null }),
  ];
  await openRfi(makeRfi(), { 'GET /rfis/42/audit': [200, { items }] });
  const entries = await within(card('History')).findAllByRole('listitem');
  expect(entries[0]).toHaveTextContent(/Suresh changed the statusDraft→Submitted.*10:00/);
  expect(entries[1]).toHaveTextContent('Suresh set EngineerAsha');
  expect(entries[2]).toHaveTextContent('11+000 → 10+500');
  expect(entries[3]).toHaveTextContent('System created the RFI');
});
