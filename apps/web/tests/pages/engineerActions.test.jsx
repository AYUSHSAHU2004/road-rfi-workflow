import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { tokenStore } from '../../src/api/tokenStore.js';
import { toIstInput } from '../../src/lib/istTime.js';
import { jsonResponse, makeUser, mockApi, renderApp } from '../helpers/renderApp.jsx';
import { answersFor, bodyOf, makeFile, makeRfi, writesOf } from '../helpers/rfis.js';

const engineer = makeUser('ENGINEER', 'Ravi');

const refusal =
  (status, code, message, details = {}) =>
  () =>
    jsonResponse(status, { code, message, details });

const inspected = makeRfi({
  displayNo: 'PKG-1/WMM/0001',
  layer: { code: 'WMM', name: 'WMM layer', seq: 4 },
  status: 'INSPECTED',
  inspectionNotes: 'Thickness fine',
  version: 4,
  allowedActions: ['approve', 'reject', 'partialApprove'],
});
inspected.revisionChain = [{ ...inspected }];

/** Opens the page of an RFI as engineer. */
async function openRfi(rfi, changes = {}) {
  const answers = { ...answersFor(rfi, engineer), ...changes };
  const fetchMock = mockApi(answers);
  renderApp(`/rfis/${rfi.id}`);
  await screen.findByRole('heading', { level: 1, name: rfi.displayNo });
  return { fetchMock, answers };
}

const click = (name, within_ = screen) => fireEvent.click(within_.getByRole('button', { name }));
const dialog = () => screen.getByRole('dialog');
const type = (label, value) =>
  fireEvent.change(within(dialog()).getByLabelText(new RegExp(`^${label}`)), {
    target: { value },
  });
const actionNames = () =>
  within(screen.getByRole('group', { name: 'Actions' }))
    .getAllByRole('button')
    .map((button) => button.textContent);

afterEach(() => {
  tokenStore.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('the RFI page shows exactly the engineer actions of allowedActions', async () => {
  await openRfi(inspected);
  expect(actionNames()).toEqual(['Approve', 'Partly approve', 'Reject']);
  expect(screen.getByText('Assigned engineer')).toBeInTheDocument();
  expect(screen.getByText('Thickness fine')).toBeInTheDocument();
});

describe('partly approve', () => {
  const open = async (changes) => {
    const opened = await openRfi(inspected, changes);
    click('Partly approve');
    return opened;
  };
  const preview = () => within(dialog()).getByRole('status').textContent;
  const slider = (name) => within(dialog()).getByRole('slider', { name });
  const submitButton = () => within(dialog()).getByRole('button', { name: 'Approve part' });

  test('starts with the first half and says what happens', async () => {
    await open();
    expect(within(dialog()).getByLabelText(/^From/)).toHaveValue('10+000');
    expect(within(dialog()).getByLabelText(/^To/)).toHaveValue('10+250');
    expect(preview()).toBe(
      '10+000 to 10+250 will be approved. 10+250 to 10+500 becomes R1 for the contractor.',
    );
    expect(within(dialog()).getByText('10+000')).toBeInTheDocument();
    expect(within(dialog()).getByText('10+500')).toBeInTheDocument();
  });

  test.each([
    ['start', '10+000', '10+300', '10+300 to 10+500 becomes R1 for'],
    ['middle', '10+100', '10+300', '10+000 to 10+100 becomes R1 and 10+300 to 10+500 becomes R2'],
    ['end', '10+200', '10+500', '10+000 to 10+200 becomes R1 for'],
  ])('typing a part at the %s moves the handles and the preview', async (_n, from, to, rest) => {
    await open();
    type('From', from);
    type('To', to);
    expect(slider('Start of the approved part')).toHaveAttribute('aria-valuetext', from);
    expect(slider('End of the approved part')).toHaveAttribute('aria-valuetext', to);
    expect(preview()).toContain(`${from} to ${to} will be approved. ${rest}`);
    expect(submitButton()).toBeEnabled();
  });

  test('dragging a handle snaps to 10 m and changes the inputs', async () => {
    await open();
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      width: 1000,
      top: 0,
      height: 40,
    });
    const end = slider('End of the approved part');
    fireEvent.pointerDown(end, { clientX: 600 });
    fireEvent.pointerMove(end, { clientX: 704 });
    expect(within(dialog()).getByLabelText(/^To/)).toHaveValue('10+300');
    expect(end).toHaveAttribute('aria-valuenow', '10300');

    fireEvent.pointerUp(end);
    const start = slider('Start of the approved part');
    fireEvent.pointerMove(start, { clientX: 140 });
    expect(within(dialog()).getByLabelText(/^From/)).toHaveValue('10+000');
    fireEvent.pointerDown(start, { clientX: 100 });
    fireEvent.pointerMove(start, { clientX: 340 });
    fireEvent.pointerMove(start, { clientX: 900 });
    expect(within(dialog()).getByLabelText(/^From/)).toHaveValue('10+290');
    expect(preview()).toContain('10+290 to 10+300 will be approved. 10+000 to 10+290 becomes R1');

    fireEvent.pointerUp(start);
    fireEvent.pointerMove(end, { clientX: 2000 });
    fireEvent.pointerMove(start, { clientX: 100 });
    expect(within(dialog()).getByLabelText(/^From/)).toHaveValue('10+290');
    expect(within(dialog()).getByLabelText(/^To/)).toHaveValue('10+300');
  });

  test('the arrow keys move a handle by 10 m', async () => {
    await open();
    const end = slider('End of the approved part');
    fireEvent.keyDown(end, { key: 'ArrowRight' });
    fireEvent.keyDown(end, { key: 'ArrowRight' });
    fireEvent.keyDown(slider('Start of the approved part'), { key: 'ArrowLeft' });
    expect(within(dialog()).getByLabelText(/^To/)).toHaveValue('10+270');
    expect(within(dialog()).getByLabelText(/^From/)).toHaveValue('10+000');
  });

  test.each([
    ['10+000', '10+500', 'That is the whole RFI — use Approve instead'],
    ['09+900', '10+300', 'The approved part must lie within 10+000 to 10+500'],
    ['10+000', '10+600', 'The approved part must lie within 10+000 to 10+500'],
    ['10+000', '', 'Enter where the approved part starts and ends'],
  ])('%s to %s cannot be sent: %s', async (from, to, message) => {
    await open();
    type('From', from);
    type('To', to);
    expect(within(dialog()).getByText(message)).toBeInTheDocument();
    expect(submitButton()).toBeDisabled();
  });

  test('sends the part, then names the new revisions as links', async () => {
    const remainder = makeRfi({
      id: 77,
      displayNo: 'PKG-1/WMM/0001/R1',
      status: 'REJECTED',
      chFrom: 10300,
      chTo: 10500,
    });
    const approved = { ...inspected, status: 'PARTLY_APPROVED', chTo: 10300, chToLabel: '10+300' };
    const { fetchMock, answers } = await open();
    answers['POST /rfis/42/partial-approve'] = () => {
      answers['GET /rfis/42'] = [200, { ...approved, allowedActions: [] }];
      return jsonResponse(200, { approved, remainders: [remainder] });
    };
    type('From', '10+000');
    type('To', '10+300');
    click('Approve part', within(dialog()));
    expect(within(dialog()).getByText('Write at least 5 characters')).toBeInTheDocument();
    type('Reason for the rest', 'Cracks after 10+300');
    click('Approve part', within(dialog()));

    expect(await screen.findByText('PKG-1/WMM/0001 partly approved')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'PKG-1/WMM/0001/R1' })).toHaveAttribute(
      'href',
      '/rfis/77',
    );
    expect(JSON.parse(bodyOf(fetchMock, 'POST', '/rfis/42/partial-approve'))).toEqual({
      version: 4,
      approvedFrom: '10+000',
      approvedTo: '10+300',
      reason: 'Cracks after 10+300',
    });
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Actions' })).toBeNull());
  });

  test('numbers new revisions after those that exist', async () => {
    const chain = [inspected, { ...inspected, id: 50, revision: 2 }];
    await openRfi({ ...inspected, revisionChain: chain });
    click('Partly approve');
    expect(preview()).toContain('becomes R3 for');
  });
});

describe('when somebody else was faster', () => {
  const STALE = 'This RFI was already approved by Anita Singh at 02 Dec 2026, 10:00 IST.';

  test('the banner shows the message of the server, and Refresh loads the RFI again', async () => {
    const { fetchMock, answers } = await openRfi(inspected, {
      'POST /rfis/42/approve': refusal(409, 'STALE_RFI', STALE),
    });
    click('Approve');
    click('Approve', within(dialog()));

    expect(await screen.findByText(STALE)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const detailCalls = () =>
      fetchMock.mock.calls.filter(([url]) => url === '/api/v1/rfis/42').length;
    await waitFor(() => expect(detailCalls()).toBe(2));

    answers['GET /rfis/42'] = [200, { ...inspected, status: 'APPROVED', allowedActions: [] }];
    click('Refresh');
    await waitFor(() => expect(detailCalls()).toBe(3));
    expect(screen.queryByText(STALE)).not.toBeInTheDocument();
    expect(await screen.findByText('Approved', { selector: 'h1 ~ span, span' })).toBeTruthy();
    expect(screen.queryByRole('group', { name: 'Actions' })).not.toBeInTheDocument();
  });

  test('NOT_ASSIGNED shows its message', async () => {
    await openRfi(inspected, {
      'POST /rfis/42/reject': refusal(403, 'NOT_ASSIGNED', 'This RFI is assigned to Anita Singh'),
    });
    click('Reject');
    type('Reason for the rejection', 'Too wet');
    click('Reject', within(dialog()));
    expect(await screen.findByText('This RFI is assigned to Anita Singh')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Refresh' })).not.toBeInTheDocument();
  });

  test('errors the user can fix stay in the dialog', async () => {
    const fields = [{ field: 'reason', message: 'too long' }];
    await openRfi(inspected, {
      'POST /rfis/42/reject': refusal(400, 'VALIDATION_ERROR', 'Check the fields', { fields }),
    });
    click('Reject');
    type('Reason for the rejection', 'Too wet');
    click('Reject', within(dialog()));
    expect(await within(dialog()).findByText('Check the fields')).toBeInTheDocument();
    expect(within(dialog()).getByText('reason: too long')).toBeInTheDocument();
    expect(within(dialog()).getByRole('button', { name: 'Reject' })).toBeEnabled();
  });
});

describe('other dialogs', () => {
  test('Approve shows what is approved and sends the remarks', async () => {
    const { fetchMock, answers } = await openRfi(inspected);
    answers['POST /rfis/42/approve'] = () =>
      jsonResponse(200, { ...inspected, status: 'APPROVED' });
    click('Approve');
    expect(within(dialog()).getByText('10+000 – 10+500 (500 m)')).toBeInTheDocument();
    expect(within(dialog()).getByText('Thickness fine')).toBeInTheDocument();
    type('Remarks', 'Good work');
    click('Approve', within(dialog()));
    expect(await screen.findByText('PKG-1/WMM/0001 approved')).toBeInTheDocument();
    expect(JSON.parse(bodyOf(fetchMock, 'POST', '/rfis/42/approve'))).toEqual({
      version: 4,
      remarks: 'Good work',
    });
  });

  test('each click of a decision sends a new Idempotency-Key', async () => {
    const { fetchMock, answers } = await openRfi(inspected);
    answers['POST /rfis/42/approve'] = refusal(409, 'STALE_RFI', 'Changed meanwhile');
    const keysSent = () =>
      fetchMock.mock.calls
        .filter(([url, options]) => url.endsWith('/approve') && options.method === 'POST')
        .map(([, options]) => options.headers['Idempotency-Key']);

    for (let i = 0; i < 2; i += 1) {
      click('Approve');
      click('Approve', within(dialog()));
      await waitFor(() => expect(keysSent()).toHaveLength(i + 1));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    }
    const [first, second] = keysSent();
    expect(first).toMatch(/^[\w-]{8,100}$/);
    expect(second).not.toBe(first);
  });

  test('Reject needs a reason of 5 characters', async () => {
    const { fetchMock } = await openRfi(inspected);
    click('Reject');
    type('Reason for the rejection', ' wet ');
    click('Reject', within(dialog()));
    expect(within(dialog()).getByText('Write at least 5 characters')).toBeInTheDocument();
    expect(writesOf(fetchMock)).toEqual([]);
  });

  test('Schedule refuses past times and sends the IST time as UTC', async () => {
    const submitted = makeRfi({ allowedActions: ['schedule'], version: 3 });
    const { fetchMock, answers } = await openRfi(submitted);
    answers['POST /rfis/42/schedule'] = ({ body }) =>
      jsonResponse(200, { ...submitted, scheduledAt: JSON.parse(body).scheduledAt });
    click('Schedule');
    const visit = within(dialog()).getByLabelText(/^Site visit/);
    expect(visit.value).toMatch(/^\d{4}-\d{2}-\d{2}T10:00$/);

    type('Site visit', toIstInput(new Date(Date.now() - 3_600_000)));
    expect(within(dialog()).getByText('The visit cannot be in the past')).toBeInTheDocument();
    click('Schedule', within(dialog()));
    expect(writesOf(fetchMock)).toEqual([]);

    type('Site visit', '2099-03-05T10:00');
    type('Note for the contractor', 'Keep the stretch clear');
    click('Schedule', within(dialog()));
    expect(
      await screen.findByText('PKG-1/GSB/0042 scheduled for 05 Mar 2099, 10:00 IST'),
    ).toBeInTheDocument();
    expect(JSON.parse(bodyOf(fetchMock, 'POST', '/rfis/42/schedule'))).toEqual({
      version: 3,
      scheduledAt: '2099-03-05T04:30:00.000Z',
      note: 'Keep the stretch clear',
    });
  });

  test('Inspect sends the notes, then the photos', async () => {
    const scheduled = makeRfi({ status: 'SCHEDULED', allowedActions: ['inspect'], version: 5 });
    const { fetchMock, answers } = await openRfi(scheduled);
    answers['POST /rfis/42/inspect'] = () =>
      jsonResponse(200, { ...scheduled, status: 'INSPECTED' });
    answers['POST /rfis/42/attachments'] = () => jsonResponse(201, { items: [] });
    Object.assign(URL, { createObjectURL: () => 'blob:1', revokeObjectURL: () => {} });
    click('Inspect');
    type('Inspection notes', 'Density 98%');
    fireEvent.change(within(dialog()).getByLabelText('Photos and reports'), {
      target: { files: [makeFile('site.jpg', 'image/jpeg')] },
    });
    click('Save inspection', within(dialog()));
    expect(await screen.findByText('PKG-1/GSB/0042 inspected')).toBeInTheDocument();
    expect(writesOf(fetchMock)).toEqual(['POST /rfis/42/inspect', 'POST /rfis/42/attachments']);
    expect(JSON.parse(bodyOf(fetchMock, 'POST', '/rfis/42/inspect'))).toEqual({
      version: 5,
      notes: 'Density 98%',
    });
  });

  test('Inspect needs notes of 5 characters', async () => {
    const scheduled = makeRfi({ status: 'SCHEDULED', allowedActions: ['inspect'] });
    const { fetchMock } = await openRfi(scheduled);
    click('Inspect');
    type('Inspection notes', ' ok ');
    click('Save inspection', within(dialog()));
    expect(within(dialog()).getByText('Write at least 5 characters')).toBeInTheDocument();
    expect(writesOf(fetchMock)).toEqual([]);
  });

  test('an inspection counts even if the photos are refused', async () => {
    const scheduled = makeRfi({ status: 'SCHEDULED', allowedActions: ['inspect'] });
    await openRfi(scheduled, {
      'POST /rfis/42/inspect': () => jsonResponse(200, { ...scheduled, status: 'INSPECTED' }),
      'POST /rfis/42/attachments': refusal(400, 'FILE_TYPE', 'Not a JPEG'),
    });
    Object.assign(URL, { createObjectURL: () => 'blob:1', revokeObjectURL: () => {} });
    click('Inspect');
    type('Inspection notes', 'Density 98%');
    fireEvent.change(within(dialog()).getByLabelText('Photos and reports'), {
      target: { files: [makeFile('site.jpg', 'image/jpeg')] },
    });
    click('Save inspection', within(dialog()));
    expect(await screen.findByText('The photos were not uploaded: Not a JPEG')).toBeInTheDocument();
    expect(screen.getByText('PKG-1/GSB/0042 inspected')).toBeInTheDocument();
  });
});
