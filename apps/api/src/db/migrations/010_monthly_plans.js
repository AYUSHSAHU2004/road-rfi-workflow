// The casts to timestamp keep the check independent of the session time zone.
const FIRST_OF_MONTH = "date_trunc('month', month::timestamp) = month::timestamp";

export async function up(knex) {
  await knex.schema.createTable('monthly_plans', (table) => {
    table.bigIncrements('id');
    table.bigInteger('package_id').notNullable().references('packages.id');
    table.bigInteger('layer_id').notNullable().references('layers.id');
    table.date('month').notNullable();
    table.decimal('planned_km', 8, 3).notNullable();
    table.bigInteger('uploaded_by').notNullable().references('users.id');
    table.timestamp('uploaded_at').notNullable().defaultTo(knex.fn.now());
    table.check(FIRST_OF_MONTH, [], 'monthly_plans_month_check');
    table.check('planned_km >= 0', [], 'monthly_plans_planned_km_check');
    table.unique(['package_id', 'layer_id', 'month']);
  });
}

export async function down(knex) {
  await knex.schema.dropTable('monthly_plans');
}
