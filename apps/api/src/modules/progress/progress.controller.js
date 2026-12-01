import * as progressService from './progress.service.js';
import * as stripService from './strip.service.js';

/** GET /packages/:id/progress */
export async function getProgress(req, res) {
  res.json(await progressService.getProgress(req.user, req.params.id, req.query));
}

/** GET /packages/:id/strip */
export async function getStrip(req, res) {
  res.json(await stripService.getStrip(req.user, req.params.id));
}

/** GET /packages/:id/strip/rfis */
export async function listStripRfis(req, res) {
  res.json({ items: await stripService.listStripRfis(req.user, req.params.id, req.query) });
}
