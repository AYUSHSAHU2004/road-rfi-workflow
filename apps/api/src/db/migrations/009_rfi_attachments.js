export async function up(knex) {
  await knex.schema.createTable('rfi_attachments', (table) => {
    table.bigIncrements('id');
    table.bigInteger('rfi_id').notNullable().references('rfis.id').index();
    table.text('original_name').notNullable();
    table.text('stored_name').notNullable();
    table.text('mime').notNullable();
    table.integer('size_bytes').notNullable();
    table.bigInteger('uploaded_by').notNullable().references('users.id');
    table.timestamp('uploaded_at').notNullable().defaultTo(knex.fn.now());
  });
}

export async function down(knex) {
  await knex.schema.dropTable('rfi_attachments');
}
