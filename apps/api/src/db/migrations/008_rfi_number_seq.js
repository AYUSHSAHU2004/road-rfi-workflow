export async function up(knex) {
  await knex.schema.createTable('rfi_number_seq', (table) => {
    table.bigInteger('package_id').notNullable().references('packages.id');
    table.bigInteger('layer_id').notNullable().references('layers.id');
    table.integer('next_no').notNullable().defaultTo(1);
    table.primary(['package_id', 'layer_id']);
  });
}

export async function down(knex) {
  await knex.schema.dropTable('rfi_number_seq');
}
