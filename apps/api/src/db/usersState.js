import { db } from './knex.js';

/** Returns "missing", "empty" or "filled" for the users table. */
async function getUsersState() {
  if (!(await db.schema.hasTable('users'))) return 'missing';
  const user = await db('users').first('id');
  return user ? 'filled' : 'empty';
}

/** Used by docker-entrypoint.sh: prints the state, so seeds only run on an empty table. */
try {
  process.stdout.write(await getUsersState());
} finally {
  await db.destroy();
}
