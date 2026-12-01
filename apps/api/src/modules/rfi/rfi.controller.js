import * as partialService from './rfi.partial.service.js';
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

/** POST /rfis/:id/schedule */
export async function schedule(req, res) {
  res.json(await rfiService.schedule(req.user, req.params.id, req.body, req.id));
}

/** POST /rfis/:id/inspect */
export async function inspect(req, res) {
  res.json(await rfiService.inspect(req.user, req.params.id, req.body, req.id));
}

/** POST /rfis/:id/approve */
export async function approve(req, res) {
  res.json(await rfiService.approve(req.user, req.params.id, req.body, req.id));
}

/** POST /rfis/:id/reject */
export async function reject(req, res) {
  res.json(await rfiService.reject(req.user, req.params.id, req.body, req.id));
}

/** POST /rfis/:id/partial-approve */
export async function partialApprove(req, res) {
  res.json(await partialService.partialApprove(req.user, req.params.id, req.body, req.id));
}

/** POST /rfis/:id/resubmit */
export async function resubmit(req, res) {
  res.status(201).json(await rfiService.resubmit(req.user, req.params.id, req.body, req.id));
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
