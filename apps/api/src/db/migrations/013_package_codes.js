/** Old and new package codes; the new ones follow the assignment. */
const RENAMES = [
  ['PKG1', 'PKG-1'],
  ['PKG2', 'PKG-2'],
];

/** Renames one package and the prefix of its RFI numbers. Does nothing if there is none. */
async function rename(knex, from, to) {
  await knex('packages').where({ code: from }).update({ code: to });
  await knex.raw(
    `UPDATE rfis SET rfi_no = :to || substr(rfi_no, length(:from) + 1)
     WHERE starts_with(rfi_no, :from || '/')`,
    { from, to },
  );
}

/** The audit log keeps the numbers of its time; it cannot be changed. */
export async function up(knex) {
  for (const [oldCode, newCode] of RENAMES) await rename(knex, oldCode, newCode);
}

export async function down(knex) {
  for (const [oldCode, newCode] of RENAMES) await rename(knex, newCode, oldCode);
}
