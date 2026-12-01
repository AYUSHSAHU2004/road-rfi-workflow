export async function up(knex) {
  await knex.schema.createTable('layers', (table) => {
    table.bigIncrements('id');
    table.text('code').notNullable().unique();
    table.text('name').notNullable();
    table.integer('seq').notNullable().unique();
    table.integer('curing_hours');
  });
}

export async function down(knex) {
  await knex.schema.dropTable('layers');
}
