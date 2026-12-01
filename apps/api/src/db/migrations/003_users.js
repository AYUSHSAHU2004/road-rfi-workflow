const ROLES = ['CONTRACTOR', 'ENGINEER', 'PM', 'ADMIN'];

export async function up(knex) {
  await knex.schema.createTable('users', (table) => {
    table.bigIncrements('id');
    table.text('name').notNullable();
    table.text('email').notNullable().unique();
    table.text('password_hash').notNullable();
    table.text('role').notNullable().checkIn(ROLES, 'users_role_check');
    table.bigInteger('company_id').notNullable().references('companies.id');
    table.boolean('active').notNullable().defaultTo(true);
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.timestamp('updated_at').notNullable().defaultTo(knex.fn.now());
    table.check('email = lower(email)', [], 'users_email_lowercase_check');
  });
}

export async function down(knex) {
  await knex.schema.dropTable('users');
}
