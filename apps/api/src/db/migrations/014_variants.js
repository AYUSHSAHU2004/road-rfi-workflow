/**
 * Variant B (revoked approval) and variant D (minimum length), with a switch per variant.
 * - status REVOKED: an approval taken back after a failed lab test; not live, not progress
 * - at_risk: live work on top of a revoked stretch; at_risk_since / at_risk_cleared_at keep
 *   "as on" figures of earlier days unchanged, like revoked_at does for revoked rows
 */
const STATUSES_BEFORE = [
  'DRAFT',
  'SUBMITTED',
  'SCHEDULED',
  'INSPECTED',
  'APPROVED',
  'REJECTED',
  'PARTLY_APPROVED',
];
const STATUSES = [...STATUSES_BEFORE, 'REVOKED'];

const statusCheck = (statuses) =>
  `ALTER TABLE rfis ADD CONSTRAINT rfis_status_check CHECK (status IN (${statuses
    .map((status) => `'${status}'`)
    .join(', ')}))`;

export async function up(knex) {
  await knex.raw('ALTER TABLE rfis DROP CONSTRAINT rfis_status_check');
  await knex.raw(statusCheck(STATUSES));

  await knex.schema.alterTable('rfis', (table) => {
    table.boolean('at_risk').notNullable().defaultTo(false);
    table.text('at_risk_reason');
    table.timestamp('at_risk_since');
    table.timestamp('at_risk_cleared_at');
    table.timestamp('revoked_at');
    table.bigInteger('revoked_by').references('users.id');
    table.text('revoke_reason');
    table.text('lab_test_ref');
    table.index(['package_id', 'at_risk']);
  });

  await knex.schema.createTable('variant_settings', (table) => {
    table.text('code').primary();
    table.boolean('enabled').notNullable();
    table.bigInteger('updated_by').references('users.id');
    table.timestamp('updated_at').notNullable().defaultTo(knex.fn.now());
    table.check("code IN ('B', 'D')", [], 'variant_settings_code_check');
  });
  await knex('variant_settings').insert([
    { code: 'B', enabled: true },
    { code: 'D', enabled: false },
  ]);
}

export async function down(knex) {
  await knex.schema.dropTable('variant_settings');
  await knex.schema.alterTable('rfis', (table) => {
    table.dropIndex(['package_id', 'at_risk']);
    table.dropColumns(
      'at_risk',
      'at_risk_reason',
      'at_risk_since',
      'at_risk_cleared_at',
      'revoked_at',
      'revoked_by',
      'revoke_reason',
      'lab_test_ref',
    );
  });
  await knex.raw('ALTER TABLE rfis DROP CONSTRAINT rfis_status_check');
  await knex.raw(statusCheck(STATUSES_BEFORE));
}
