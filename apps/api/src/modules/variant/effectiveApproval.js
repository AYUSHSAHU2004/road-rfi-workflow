import { APPROVED_STATUSES, RFI_STATUS } from '@rfi/shared';

/**
 * Variant B: the one meaning of "approved" for progress, the layer rule, planned vs actual,
 * stuck stretches and the strip. An RFI counts at a moment when it was approved and not yet
 * revoked then, and was not at risk then. The time columns keep figures of earlier days as they
 * were.
 *
 * Callers filter on decided_at themselves; these only add the variant B conditions.
 */

/** Approved, or revoked only after the moment. */
function whereApprovedAt(query, at) {
  return query.where((approved) =>
    approved
      .whereIn('rfis.status', APPROVED_STATUSES)
      .orWhere((revoked) =>
        revoked.where('rfis.status', RFI_STATUS.REVOKED).where('rfis.revoked_at', '>', at),
      ),
  );
}

/** At risk at the moment: flagged by then and not cleared by then. */
function atRiskAt(query, at) {
  return query
    .whereNotNull('rfis.at_risk_since')
    .where('rfis.at_risk_since', '<=', at)
    .where((open) =>
      open.whereNull('rfis.at_risk_cleared_at').orWhere('rfis.at_risk_cleared_at', '>', at),
    );
}

/**
 * Keeps the RFIs that count as approved work at a moment.
 * @param {import('knex').Knex.QueryBuilder} query on rfis
 * @param {Date} at
 */
export function whereEffectivelyApproved(query, at) {
  return whereApprovedAt(query, at).whereNot((risky) => atRiskAt(risky, at));
}

/**
 * Keeps the approved RFIs that are at risk at a moment: approved work that does not count.
 * @param {import('knex').Knex.QueryBuilder} query on rfis
 * @param {Date} at
 */
export function whereApprovedAtRisk(query, at) {
  return atRiskAt(whereApprovedAt(query, at), at);
}
