export async function up(knex) {
  await knex.schema.createTable('packages', (table) => {
    table.bigIncrements('id');
    table.text('code').notNullable().unique();
    table.text('name').notNullable();
    table.integer('start_ch').notNullable().defaultTo(0);
    table.integer('end_ch').notNullable().defaultTo(20000);
    table.bigInteger('contractor_company_id').notNullable().references('companies.id');
    table.check('end_ch > start_ch', [], 'packages_range_check');
  });
}

export async function down(knex) {
  await knex.schema.dropTable('packages');
}
