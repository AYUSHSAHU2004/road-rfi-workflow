import * as plannedVsActualService from './plannedVsActual.service.js';
import * as progressService from './progress.service.js';
import * as stripService from './strip.service.js';
import * as stuckService from './stuck.service.js';
import * as summaryService from './summary.service.js';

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

/** GET /packages/:id/planned-vs-actual */
export async function getPlannedVsActual(req, res) {
  res.json(await plannedVsActualService.getPlannedVsActual(req.user, req.params.id, req.query));
}

/** GET /packages/:id/stuck */
export async function getStuck(req, res) {
  res.json(await stuckService.getStuck(req.user, req.params.id));
}

/** GET /packages/:id/summary */
export async function getSummary(req, res) {
  res.json(await summaryService.getSummary(req.user, req.params.id));
}
