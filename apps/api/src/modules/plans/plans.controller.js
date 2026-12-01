import { planRowsSchema } from './plans.schemas.js';
import * as plansService from './plans.service.js';

/** POST /plans/upload: a CSV file in the field "file", or JSON { rows }. */
export async function upload(req, res) {
  const result = req.file
    ? await plansService.uploadCsv(req.user, req.file.buffer, req.id)
    : await plansService.uploadRows(req.user, planRowsSchema.parse(req.body ?? {}).rows, req.id);
  res.json(result);
}

/** GET /plans */
export async function list(req, res) {
  res.json({ items: await plansService.listPlans(req.user, req.query) });
}
