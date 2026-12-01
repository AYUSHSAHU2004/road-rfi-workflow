import createKnex from 'knex';
import pg from 'pg';
import knexConfig from '../../knexfile.js';

const { setTypeParser, builtins } = pg.types;

// Ids, counts and planned km fit in a JS number. Dates have no time zone: keep them "YYYY-MM-DD".
setTypeParser(builtins.INT8, Number);
setTypeParser(builtins.NUMERIC, Number);
setTypeParser(builtins.DATE, (text) => text);

/** The single Knex instance of the process. It connects lazily, on the first query. */
export const db = createKnex(knexConfig);
