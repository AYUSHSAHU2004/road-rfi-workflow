import { formatChainage } from './chainage.js';
import { formatDateTimeIST } from './format.js';

const NONE = '–';

/** What the columns in the audit log are called for people. */
const FIELD_LABELS = {
  rfi_no: 'RFI number',
  package_id: 'Package',
  layer_id: 'Layer',
  ch_from: 'From',
  ch_to: 'To',
  description: 'Description',
  submitted_at: 'Submitted',
  scheduled_at: 'Site visit',
  schedule_note: 'Note for the visit',
  assigned_engineer_id: 'Engineer',
  inspected_at: 'Inspected',
  inspection_notes: 'Inspection notes',
  decided_at: 'Decided',
  decided_by: 'Decided by',
  decision_remarks: 'Remarks',
  reject_reason: 'Reason for the rejection',
  revoked_at: 'Revoked',
  revoked_by: 'Revoked by',
  revoke_reason: 'Reason for the revoke',
  lab_test_ref: 'Lab test',
};

const formatTime = (value) => formatDateTimeIST(value);

/** How a value is shown, by column; anything else is shown as it is. */
const FORMATS = {
  ch_from: (value) => formatChainage(value),
  ch_to: (value) => formatChainage(value),
  submitted_at: formatTime,
  scheduled_at: formatTime,
  inspected_at: formatTime,
  decided_at: formatTime,
  revoked_at: formatTime,
  package_id: (value, { packages }) => packages.get(value),
  layer_id: (value, { layers }) => layers.get(value),
  assigned_engineer_id: (value, { people }) => people.get(value),
  decided_by: (value, { people }) => people.get(value),
  revoked_by: (value, { people }) => people.get(value),
};

/** Shows a value of the audit log; an id without a name stays an id. */
function formatValue(field, value, names) {
  if (value === null || value === undefined) return NONE;
  const text = FORMATS[field]?.(value, names) ?? value;
  return typeof text === 'object' ? JSON.stringify(text) : String(text);
}

const rangeText = ({ chFrom, chTo }) => `${chFrom} – ${chTo}`;

function describeSplit({ newValue }) {
  const rest = newValue.remainders.map(rangeText).join(', ');
  return `approved ${rangeText(newValue.approved)} and split off ${rest}`;
}

/** Variant B: a partial revoke; the kept parts stay approved as new revisions. */
function describeRevokeSplit({ newValue }) {
  const kept = newValue.kept.map((part) => `${rangeText(part)} (R${part.revision})`).join(', ');
  return `revoked ${rangeText(newValue.revoked)}; still approved: ${kept}`;
}

/** Sentences for entries that are more than a changed value. */
const SENTENCES = {
  CREATE: ({ field, newValue }) =>
    field === 'attachment' ? `added the file ${newValue.originalName}` : 'created the RFI',
  DELETE: ({ field, oldValue }) =>
    field === 'attachment' ? `deleted the file ${oldValue.originalName}` : 'deleted the RFI',
  RESUBMIT: () => 'created this revision',
  SPLIT: describeSplit,
  SPLIT_REMAINDER: () => 'split this part off',
  STATUS_CHANGE: () => 'changed the status',
  REVOKE_SPLIT: describeRevokeSplit,
  FLAG_AT_RISK: ({ newValue }) => `marked it at risk: ${newValue}`,
  CLEAR_AT_RISK: () => 'cleared the risk: the layers below are approved again',
};

/**
 * Turns an entry of an RFI's history into what is shown.
 * @param {object} entry of GET /rfis/:id/audit
 * @param {{ packages: Map, layers: Map, people: Map }} names by id
 * @returns {{
 *   text: string,
 *   statuses?: [string, string],
 *   change?: { label: string, from: string | null, to: string },
 * }}
 */
export function describeAudit(entry, names) {
  if (entry.action === 'STATUS_CHANGE') {
    return { text: SENTENCES.STATUS_CHANGE(), statuses: [entry.oldValue, entry.newValue] };
  }
  if (entry.action === 'UPDATE') {
    const { field, oldValue, newValue } = entry;
    const isFirst = oldValue === null;
    const change = {
      label: FIELD_LABELS[field] ?? field,
      from: isFirst ? null : formatValue(field, oldValue, names),
      to: formatValue(field, newValue, names),
    };
    return { text: isFirst ? 'set' : 'changed', change };
  }
  return { text: SENTENCES[entry.action]?.(entry) ?? entry.action };
}
