import { decisionHeaders } from '../lib/idempotencyKey.js';
import { apiFetch } from './client.js';

/** Calls of the RFI endpoints. Pages use the hooks in hooks/useRfis.js for reading. */

export const createDraft = (input) => apiFetch('/rfis', { method: 'POST', body: input });

export const updateDraft = (id, input) => apiFetch(`/rfis/${id}`, { method: 'PUT', body: input });

export const deleteDraft = (id) => apiFetch(`/rfis/${id}`, { method: 'DELETE' });

/** Decisions send an Idempotency-Key, so a repeat of the same click cannot run twice. */
export const submitRfi = (id) =>
  apiFetch(`/rfis/${id}/submit`, { method: 'POST', headers: decisionHeaders() });

export const resubmitRfi = ({ id, version }) =>
  apiFetch(`/rfis/${id}/resubmit`, {
    method: 'POST',
    body: { version },
    headers: decisionHeaders(),
  });

/** Uploads files to an RFI. */
export function uploadFiles(id, files) {
  const body = new FormData();
  files.forEach((file) => body.append('files', file));
  return apiFetch(`/rfis/${id}/attachments`, { method: 'POST', body });
}

export const deleteAttachment = (id) => apiFetch(`/attachments/${id}`, { method: 'DELETE' });

/** Gets the content of an attachment as a Blob. */
export const downloadAttachment = (id) => apiFetch(`/attachments/${id}/download`, { asBlob: true });

/**
 * Engineer actions; each sends the version the user saw and a new Idempotency-Key, and returns
 * the changed RFI.
 */
const act =
  (action) =>
  ({ id, ...body }) =>
    apiFetch(`/rfis/${id}/${action}`, { method: 'POST', body, headers: decisionHeaders() });

export const scheduleRfi = act('schedule');
export const inspectRfi = act('inspect');
export const approveRfi = act('approve');
export const rejectRfi = act('reject');

/** Approves a part; returns { approved, remainders }. */
export const partialApproveRfi = act('partial-approve');

/** Variant B: revokes an approval; returns { revoked, approved, atRisk }. */
export const revokeRfi = act('revoke');
