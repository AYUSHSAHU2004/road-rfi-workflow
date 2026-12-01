import * as rfiService from './rfi.service.js';

/** POST /rfis */
export async function createDraft(req, res) {
  res.status(201).json(await rfiService.createDraft(req.user, req.body, req.id));
}

/** PUT /rfis/:id */
export async function updateDraft(req, res) {
  res.json(await rfiService.updateDraft(req.user, req.params.id, req.body, req.id));
}

/** DELETE /rfis/:id */
export async function deleteDraft(req, res) {
  await rfiService.deleteDraft(req.user, req.params.id, req.id);
  res.status(204).end();
}

/** POST /rfis/:id/submit */
export async function submit(req, res) {
  res.json(await rfiService.submit(req.user, req.params.id, req.id));
}

/** GET /rfis */
export async function list(req, res) {
  res.json(await rfiService.list(req.user, req.query));
}

/** GET /rfis/:id */
export async function get(req, res) {
  res.json(await rfiService.get(req.user, req.params.id));
}

/** GET /rfis/:id/audit */
export async function getAudit(req, res) {
  res.json({ items: await rfiService.getAudit(req.user, req.params.id) });
}
