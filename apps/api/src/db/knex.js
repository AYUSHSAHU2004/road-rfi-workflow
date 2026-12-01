import createKnex from 'knex';
import knexConfig from '../../knexfile.js';

/** The single Knex instance of the process. It connects lazily, on the first query. */
export const db = createKnex(knexConfig);
