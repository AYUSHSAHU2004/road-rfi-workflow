import { describeAudit } from '../../src/lib/auditText.js';

const NAMES = {
  packages: new Map([[1, 'PKG-1']]),
  layers: new Map([[3, 'GSB']]),
  people: new Map([[8, 'Asha']]),
};
const describeEntry = (entry) =>
  describeAudit({ field: null, oldValue: null, newValue: null, ...entry }, NAMES);

test('a status change is told by its two statuses', () => {
  const entry = {
    action: 'STATUS_CHANGE',
    field: 'status',
    oldValue: 'DRAFT',
    newValue: 'SUBMITTED',
  };
  expect(describeEntry(entry)).toEqual({
    text: 'changed the status',
    statuses: ['DRAFT', 'SUBMITTED'],
  });
});

test.each([
  ['ch_from', 10000, 10500, { label: 'From', from: '10+000', to: '10+500' }],
  ['description', 'old', 'new', { label: 'Description', from: 'old', to: 'new' }],
  ['layer_id', 3, 4, { label: 'Layer', from: 'GSB', to: '4' }],
  ['package_id', 9, 1, { label: 'Package', from: '9', to: 'PKG-1' }],
  ['assigned_engineer_id', null, 8, { label: 'Engineer', from: null, to: 'Asha' }],
  ['scheduled_at', null, '2026-07-01T04:30:00Z', { label: 'Site visit', from: null }],
  ['schedule_note', 'old', null, { label: 'Note for the visit', from: 'old', to: '–' }],
  ['new_column', { a: 1 }, true, { label: 'new_column', from: '{"a":1}', to: 'true' }],
])('a change of %s is shown for people', (field, oldValue, newValue, change) => {
  const result = describeEntry({ action: 'UPDATE', field, oldValue, newValue });
  expect(result.text).toBe(oldValue === null ? 'set' : 'changed');
  expect(result.change).toMatchObject(change);
});

test('times are shown in IST', () => {
  const newValue = '2026-07-01T04:30:00Z';
  const { change } = describeEntry({ action: 'UPDATE', field: 'decided_at', newValue });
  expect(change.to).toMatch(/10:00/);
});

test.each([
  ['created the RFI', { action: 'CREATE', newValue: { chFrom: 0 } }],
  [
    'added the file a.pdf',
    { action: 'CREATE', field: 'attachment', newValue: { originalName: 'a.pdf' } },
  ],
  [
    'deleted the file a.pdf',
    { action: 'DELETE', field: 'attachment', oldValue: { originalName: 'a.pdf' } },
  ],
  ['deleted the RFI', { action: 'DELETE' }],
  ['created this revision', { action: 'RESUBMIT', newValue: 'x' }],
  ['split this part off', { action: 'SPLIT_REMAINDER' }],
  [
    'revoked 10+100 – 10+300; still approved: 10+000 – 10+100 (R1), 10+300 – 10+500 (R2)',
    {
      action: 'REVOKE_SPLIT',
      newValue: {
        revoked: { chFrom: '10+100', chTo: '10+300' },
        kept: [
          { id: 2, revision: 1, chFrom: '10+000', chTo: '10+100' },
          { id: 3, revision: 2, chFrom: '10+300', chTo: '10+500' },
        ],
      },
    },
  ],
  [
    'marked it at risk: GSB approval revoked on 10+000 to 10+500 (lab test L-1)',
    { action: 'FLAG_AT_RISK', newValue: 'GSB approval revoked on 10+000 to 10+500 (lab test L-1)' },
  ],
  ['cleared the risk: the layers below are approved again', { action: 'CLEAR_AT_RISK' }],
  ['SOMETHING_NEW', { action: 'SOMETHING_NEW' }],
])('says "%s"', (text, entry) => {
  expect(describeEntry(entry)).toEqual({ text });
});
