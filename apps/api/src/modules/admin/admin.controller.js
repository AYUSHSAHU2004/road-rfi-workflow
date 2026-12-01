import { searchAudit } from '../audit/audit.service.js';
import * as companies from '../companies/companies.service.js';
import * as layers from '../layers/layers.service.js';
import * as packages from '../packages/packages.service.js';
import * as users from '../users/users.admin.service.js';
import { resetDemo } from './demo.service.js';

/** Handles GET: sends the whole list. */
const sendList = (list) => async (req, res) => res.json({ items: await list(req) });

/** Handles POST: create(user, input, requestId). */
const sendCreated = (create) => async (req, res) =>
  res.status(201).json(await create(req.user, req.body, req.id));

/** Handles PUT: update(user, id, input, requestId). */
const sendUpdated = (update) => async (req, res) =>
  res.json(await update(req.user, req.params.id, req.body, req.id));

export const listCompanies = sendList(() => companies.listCompanies());
export const createCompany = sendCreated(companies.createCompany);
export const updateCompany = sendUpdated(companies.updateCompany);

export const listPackages = sendList((req) => packages.listPackages(req.user));
export const createPackage = sendCreated(packages.createPackage);
export const updatePackage = sendUpdated(packages.updatePackage);

export const listLayers = sendList(() => layers.listLayers());
export const addLayer = sendCreated(layers.addLayer);
export const updateLayer = sendUpdated(layers.updateLayer);

export const listUsers = sendList((req) => users.listUsers(req.query));
export const createUser = sendCreated(users.createUser);
export const updateUser = sendUpdated(users.updateUser);
export const assignPackages = sendUpdated(users.assignPackages);

/** POST /admin/users/:id/reset-password */
export async function resetPassword(req, res) {
  res.json(await users.resetPassword(req.user, req.params.id, req.id));
}

/** GET /admin/audit */
export async function listAudit(req, res) {
  res.json(await searchAudit(req.query));
}

/** POST /admin/reset-demo */
export async function reset(req, res) {
  await resetDemo(req.user);
  res.status(204).end();
}
