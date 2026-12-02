const MAX_LENGTH = 120;

/**
 * A value of the audit log as short text: plain values as they are, objects as compact JSON,
 * cut after 120 characters.
 * @param {unknown} value
 * @returns {{ text: string, full: string }} full is the whole JSON, for a tooltip
 */
export function compactValue(value) {
  if (value === null || value === undefined) return { text: '–', full: '' };
  const full = typeof value === 'object' ? JSON.stringify(value) : String(value);
  const text = full.length > MAX_LENGTH ? `${full.slice(0, MAX_LENGTH - 1)}…` : full;
  return { text, full };
}

/** Kinds of records in the log, for the filter. */
export const AUDIT_ENTITIES = ['rfi', 'plan', 'package', 'layer', 'user', 'company', 'variant'];

/** Actions the API writes, for the filter. */
export const AUDIT_ACTIONS = [
  'CREATE',
  'UPDATE',
  'DELETE',
  'STATUS_CHANGE',
  'RESUBMIT',
  'SPLIT',
  'SPLIT_REMAINDER',
  'REVOKE_SPLIT',
  'FLAG_AT_RISK',
  'CLEAR_AT_RISK',
  'LOGIN',
  'RESET_PASSWORD',
];
