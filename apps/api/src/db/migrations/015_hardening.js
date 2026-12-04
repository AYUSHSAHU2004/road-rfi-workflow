/**
 * Phase 24 hardening.
 * - idempotency_keys: the stored answer of a decision sent with an Idempotency-Key header, so a
 *   repeat (a retry, a double click) gets the same answer instead of running again. One key per
 *   user; rows older than 24 h are deleted when keys are read. status_code null = still running.
 * - revoked_refresh_tokens: refresh tokens ended by a logout, by their jti, until they expire.
 */
export async function up(knex) {
  await knex.schema.createTable('idempotency_keys', (table) => {
    table.bigIncrements('id');
    table.text('key').notNullable();
    table.bigInteger('user_id').notNullable().references('users.id');
    table.text('route').notNullable();
    table.integer('status_code');
    table.jsonb('response_body');
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.unique(['key', 'user_id'], { indexName: 'idempotency_keys_key_user_unique' });
    table.index('created_at');
  });

  await knex.schema.createTable('revoked_refresh_tokens', (table) => {
    table.text('jti').primary();
    table.timestamp('expires_at').notNullable().index();
  });
}

export async function down(knex) {
  await knex.schema.dropTable('revoked_refresh_tokens');
  await knex.schema.dropTable('idempotency_keys');
}
