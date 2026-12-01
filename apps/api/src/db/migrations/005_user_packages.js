export async function up(knex) {
  await knex.schema.createTable('user_packages', (table) => {
    table.bigInteger('user_id').notNullable().references('users.id');
    table.bigInteger('package_id').notNullable().references('packages.id');
    table.primary(['user_id', 'package_id']);
  });
}

export async function down(knex) {
  await knex.schema.dropTable('user_packages');
}
