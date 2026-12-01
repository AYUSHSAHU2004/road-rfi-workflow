const STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'SCHEDULED',
  'INSPECTED',
  'APPROVED',
  'REJECTED',
  'PARTLY_APPROVED',
];

/** Two live RFIs of the same package and layer may never overlap; touching is allowed. */
const NO_OVERLAP_CONSTRAINT = `
  ALTER TABLE rfis ADD CONSTRAINT rfis_no_overlap_live
  EXCLUDE USING gist (package_id WITH =, layer_id WITH =, ch_range WITH &&)
  WHERE (status IN ('SUBMITTED', 'SCHEDULED', 'INSPECTED', 'APPROVED', 'PARTLY_APPROVED'))
`;

export async function up(knex) {
  await knex.schema.createTable('rfis', (table) => {
    table.bigIncrements('id');
    table.text('rfi_no');
    table.integer('revision').notNullable().defaultTo(0);
    table.bigInteger('package_id').notNullable().references('packages.id');
    table.bigInteger('layer_id').notNullable().references('layers.id');
    table.integer('ch_from').notNullable();
    table.integer('ch_to').notNullable();
    // Without CASE a reversed range fails inside int4range() before the check below can report it.
    table.specificType(
      'ch_range',
      'int4range GENERATED ALWAYS AS (CASE WHEN ch_to > ch_from THEN int4range(ch_from, ch_to) END) STORED',
    );
    table.text('status').notNullable().checkIn(STATUSES, 'rfis_status_check');
    table.text('description');
    table.bigInteger('raised_by').notNullable().references('users.id');
    table.bigInteger('assigned_engineer_id').references('users.id');
    table.timestamp('submitted_at');
    table.timestamp('scheduled_at');
    table.timestamp('inspected_at');
    table.text('inspection_notes');
    table.timestamp('decided_at');
    table.bigInteger('decided_by').references('users.id');
    table.text('reject_reason');
    table.bigInteger('parent_rfi_id').references('rfis.id');
    table.integer('version').notNullable().defaultTo(1);
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at').notNullable().defaultTo(knex.fn.now());

    table.check('ch_to > ch_from', [], 'rfis_range_check');
    table.unique(['rfi_no', 'revision']);
    table.index(['package_id', 'layer_id', 'status']);
    table.index(['assigned_engineer_id', 'status']);
    table.index(['rfi_no']);
    table.index(['ch_range'], 'rfis_ch_range_index', 'gist');
  });
  await knex.raw(NO_OVERLAP_CONSTRAINT);
}

export async function down(knex) {
  await knex.schema.dropTable('rfis');
}
