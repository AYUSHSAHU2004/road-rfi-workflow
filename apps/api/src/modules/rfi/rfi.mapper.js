import { formatChainage } from '@rfi/shared';

const toPerson = (id, name) => (id === null ? null : { id, name });

/**
 * Turns an RFI row with details into its short form, for revision lists.
 * @param {object} row from rfi.repo.js
 */
export function toShortDto(row) {
  return {
    id: row.id,
    rfiNo: row.rfi_no,
    revision: row.revision,
    displayNo: row.display_no,
    status: row.status,
    chFrom: row.ch_from,
    chTo: row.ch_to,
    chFromLabel: formatChainage(row.ch_from),
    chToLabel: formatChainage(row.ch_to),
    lengthM: row.ch_to - row.ch_from,
  };
}

/**
 * Turns an RFI row with details into what the API returns.
 * @param {object} row from rfi.repo.js
 */
export function toDto(row) {
  return {
    ...toShortDto(row),
    package: { id: row.package_id, code: row.package_code },
    layer: { code: row.layer_code, name: row.layer_name, seq: row.layer_seq },
    description: row.description,
    raisedBy: toPerson(row.raised_by, row.raised_by_name),
    assignedEngineer: toPerson(row.assigned_engineer_id, row.assigned_engineer_name),
    decidedBy: toPerson(row.decided_by, row.decided_by_name),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    submittedAt: row.submitted_at,
    scheduledAt: row.scheduled_at,
    inspectedAt: row.inspected_at,
    decidedAt: row.decided_at,
    scheduleNote: row.schedule_note,
    inspectionNotes: row.inspection_notes,
    decisionRemarks: row.decision_remarks,
    rejectReason: row.reject_reason,
    parentRfiId: row.parent_rfi_id,
    actionNeeded: row.action_needed,
    overdue: row.overdue,
    atRisk: row.at_risk,
    atRiskReason: row.at_risk_reason,
    atRiskSince: row.at_risk_since,
    revokedAt: row.revoked_at,
    revokedBy: toPerson(row.revoked_by, row.revoked_by_name),
    revokeReason: row.revoke_reason,
    labTestRef: row.lab_test_ref,
    version: row.version,
  };
}
