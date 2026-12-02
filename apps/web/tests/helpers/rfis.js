import { formatChainage } from '../../src/lib/chainage.js';
import { makeUser, sessionOf } from './renderApp.jsx';

export const LAYERS = ['EMB', 'SG', 'GSB', 'WMM', 'DBM', 'BC'].map((code, i) => ({
  id: i + 1,
  code,
  name: `${code} layer`,
  seq: i + 1,
  curingHours: 0,
}));

/** An RFI as GET /rfis/:id returns it. */
export function makeRfi(changes = {}) {
  const { chFrom = 10000, chTo = 10500 } = changes;
  return {
    id: 42,
    rfiNo: 'PKG-1/GSB/0042',
    revision: 0,
    displayNo: 'PKG-1/GSB/0042',
    status: 'SUBMITTED',
    chFrom,
    chTo,
    chFromLabel: formatChainage(chFrom),
    chToLabel: formatChainage(chTo),
    lengthM: chTo - chFrom,
    package: { id: 1, code: 'PKG-1' },
    layer: { code: 'GSB', name: 'GSB layer', seq: 3 },
    description: 'Rolled and tested',
    raisedBy: { id: 7, name: 'Test User' },
    assignedEngineer: { id: 8, name: 'Asha' },
    decidedBy: null,
    createdAt: '2026-07-01T04:30:00.000Z',
    updatedAt: '2026-07-01T04:30:00.000Z',
    submittedAt: '2026-07-01T04:30:00.000Z',
    scheduledAt: null,
    inspectedAt: null,
    decidedAt: null,
    scheduleNote: null,
    inspectionNotes: null,
    decisionRemarks: null,
    rejectReason: null,
    parentRfiId: null,
    actionNeeded: false,
    version: 2,
    revisionChain: [],
    parent: null,
    allowedActions: [],
    ...changes,
  };
}

/** A draft without a number. */
export const makeDraft = (changes = {}) =>
  makeRfi({
    rfiNo: null,
    displayNo: 'Draft #42',
    status: 'DRAFT',
    submittedAt: null,
    allowedActions: ['edit', 'delete', 'submit'],
    ...changes,
  });

/** Answers for a contractor who looks at one RFI. */
export const answersFor = (rfi, user = makeUser('CONTRACTOR')) => ({
  ...sessionOf(user, [
    { id: 1, code: 'PKG-1', name: 'Section A', startCh: 0, endCh: 20000 },
    { id: 2, code: 'PKG-2', name: 'Section B', startCh: 20000, endCh: 40000 },
  ]),
  'GET /layers': [200, { items: LAYERS }],
  'GET /rfis': [200, { items: [rfi], page: 1, pageSize: 20, total: 1 }],
  [`GET /rfis/${rfi.id}`]: [200, rfi],
  [`GET /rfis/${rfi.id}/audit`]: [200, { items: [] }],
  [`GET /rfis/${rfi.id}/attachments`]: [200, { items: [], canUpload: false }],
});

/** "METHOD /path" of the calls that changed something, in their order; the live check only reads. */
export const writesOf = (fetchMock) =>
  fetchMock.mock.calls
    .map(([url, { method = 'GET' } = {}]) => `${method} ${url.replace('/api/v1', '')}`)
    .filter(
      (call) =>
        !call.startsWith('GET') && !['POST /auth/refresh', 'POST /rfis/check'].includes(call),
    );

/** Body of the last call of a method and path. */
export const bodyOf = (fetchMock, method, path) =>
  fetchMock.mock.calls.findLast(
    ([url, options]) => url === `/api/v1${path}` && options?.method === method,
  )[1].body;

/** A file with a size that is only claimed. */
export function makeFile(name, type, size = 2048) {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}
