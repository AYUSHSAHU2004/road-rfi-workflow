/** Optional texts of the engineer: when planning the visit and when approving. */
export async function up(knex) {
  await knex.schema.alterTable('rfis', (table) => {
    table.text('schedule_note');
    table.text('decision_remarks');
  });
}

export async function down(knex) {
  await knex.schema.alterTable('rfis', (table) => {
    table.dropColumn('schedule_note');
    table.dropColumn('decision_remarks');
  });
}
