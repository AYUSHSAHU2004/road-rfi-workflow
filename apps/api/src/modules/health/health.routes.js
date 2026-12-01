import { Router } from 'express';
import { clock } from '../../common/clock.js';
import { logger } from '../../common/logger.js';
import { db } from '../../db/knex.js';

/** GET /health: 200 when the database answers, otherwise 503. */
async function getHealth(req, res) {
  try {
    await db.raw('select 1');
  } catch (err) {
    logger.error({ err, reqId: req.id }, 'Database health check failed');
    res.status(503).json({ status: 'degraded', db: 'down' });
    return;
  }
  res.json({ status: 'ok', db: 'up', time: clock.now().toISOString() });
}

export const healthRoutes = Router().get('/', getHealth);
