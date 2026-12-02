import { clock } from '../../common/clock.js';
import { notFound } from '../../common/errors.js';
import { db } from '../../db/knex.js';
import { record } from '../audit/audit.service.js';

/** The variants this build has, and their setting when no row says otherwise. */
export const VARIANTS = Object.freeze({
  B: {
    name: 'Revoked approval',
    description:
      'An engineer revokes an approval after a failed lab test; work on top of it is at risk.',
    enabledByDefault: true,
  },
  D: {
    name: 'Minimum length',
    description:
      'An RFI must cover at least the minimum length, unless it exactly fills a shorter gap.',
    enabledByDefault: false,
  },
});

const ENTITY = 'variant';

/**
 * Tells whether a variant is switched on. Every variant rule asks this, never anything else.
 * @param {import('knex').Knex} trx
 * @param {'B' | 'D'} code
 */
export async function isVariantEnabled(trx, code) {
  const row = await trx('variant_settings').where({ code }).first('enabled');
  return row?.enabled ?? VARIANTS[code].enabledByDefault;
}

/** Lists the variants with their switch. */
export async function listVariants(trx = db) {
  const rows = await trx('variant_settings').select('code', 'enabled', 'updated_at');
  return Object.entries(VARIANTS).map(([code, { name, description, enabledByDefault }]) => {
    const row = rows.find((candidate) => candidate.code === code);
    return {
      code,
      name,
      description,
      enabled: row?.enabled ?? enabledByDefault,
      updatedAt: row?.updated_at ?? null,
    };
  });
}

/**
 * Switches a variant on or off and audits the change.
 * @param {object} user req.user, an admin
 * @param {string} code
 * @param {boolean} enabled
 * @param {string} requestId
 */
export function setVariant(user, code, enabled, requestId) {
  if (!Object.hasOwn(VARIANTS, code)) throw notFound('NOT_FOUND', `There is no variant ${code}`);
  return db.transaction(async (trx) => {
    const before = await isVariantEnabled(trx, code);
    if (before !== enabled) {
      await trx('variant_settings')
        .insert({ code, enabled, updated_by: user.id, updated_at: clock.now() })
        .onConflict('code')
        .merge();
      await record(trx, {
        entity: ENTITY,
        entityId: code,
        actorId: user.id,
        requestId,
        action: 'UPDATE',
        field: 'enabled',
        oldValue: before,
        newValue: enabled,
      });
    }
    return (await listVariants(trx)).find((variant) => variant.code === code);
  });
}
