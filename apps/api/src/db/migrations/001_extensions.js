/** btree_gist lets the overlap constraint compare ids (=) and ranges (&&) in one index. */
export async function up(knex) {
  await knex.raw('CREATE EXTENSION IF NOT EXISTS btree_gist');
}

export async function down(knex) {
  await knex.raw('DROP EXTENSION IF EXISTS btree_gist');
}
