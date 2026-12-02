import { revoke } from './revoke.service.js';
import { checkSubmission } from './submission.js';
import { listVariants, setVariant } from './variantSettings.js';

/** GET /variants */
export async function list(req, res) {
  res.json({ items: await listVariants() });
}

/** PUT /admin/variants/:code */
export async function set(req, res) {
  res.json(await setVariant(req.user, req.params.code, req.body.enabled, req.id));
}

/** POST /rfis/check */
export async function check(req, res) {
  res.json(await checkSubmission(req.user, req.body));
}

/** POST /rfis/:id/revoke */
export async function revokeRfi(req, res) {
  res.json(await revoke(req.user, req.params.id, req.body, req.id));
}
