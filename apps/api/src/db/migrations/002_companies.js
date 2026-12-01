export async function up(knex) {
  await knex.schema.createTable('companies', (table) => {
    table.bigIncrements('id');
    table.text('name').notNullable().unique();
    table.text('type').notNullable().checkIn(['CONTRACTOR', 'CLIENT'], 'companies_type_check');
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
  });
}

export async function down(knex) {
  await knex.schema.dropTable('companies');
}
