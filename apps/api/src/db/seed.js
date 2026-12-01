import { db } from './knex.js';
import { seedDatabase } from './seedHelpers.js';

/** Command behind "npm run seed"; also used by docker-entrypoint.sh. */
try {
  const [files] = await seedDatabase(db);
  process.stdout.write(`Ran ${files.length} seed files\n`);
} finally {
  await db.destroy();
}
