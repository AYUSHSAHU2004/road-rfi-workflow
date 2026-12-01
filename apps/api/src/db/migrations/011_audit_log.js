/** Refuses every UPDATE, DELETE and TRUNCATE, also in a session that turns normal triggers off. */
const APPEND_ONLY = `
  CREATE FUNCTION audit_log_readonly() RETURNS trigger AS $$
  BEGIN
    RAISE EXCEPTION 'audit_log is append-only';
  END;
  $$ LANGUAGE plpgsql;

  CREATE TRIGGER audit_log_no_update BEFORE UPDATE OR DELETE ON audit_log
    FOR EACH ROW EXECUTE FUNCTION audit_log_readonly();

  CREATE TRIGGER audit_log_no_truncate BEFORE TRUNCATE ON audit_log
    EXECUTE FUNCTION audit_log_readonly();

  ALTER TABLE audit_log ENABLE ALWAYS TRIGGER audit_log_no_update;
  ALTER TABLE audit_log ENABLE ALWAYS TRIGGER audit_log_no_truncate;
`;

export async function up(knex) {
  await knex.schema.createTable('audit_log', (table) => {
    table.bigIncrements('id');
    table.text('entity').notNullable();
    table.text('entity_id').notNullable();
    table.text('action').notNullable();
    table.text('field');
    table.jsonb('old_value');
    table.jsonb('new_value');
    table.bigInteger('actor_id').references('users.id');
    table.text('request_id');
    table.timestamp('at').notNullable().defaultTo(knex.fn.now());
    table.index(['entity', 'entity_id']);
    table.index(['actor_id']);
    table.index(['at']);
  });
  await knex.raw(APPEND_ONLY);
}

export async function down(knex) {
  await knex.schema.dropTable('audit_log');
  await knex.raw('DROP FUNCTION audit_log_readonly()');
}
