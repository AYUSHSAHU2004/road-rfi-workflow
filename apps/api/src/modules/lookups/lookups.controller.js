import * as layersService from '../layers/layers.service.js';
import * as packagesService from '../packages/packages.service.js';
import * as usersService from '../users/users.admin.service.js';

/** GET /layers */
export async function listLayers(req, res) {
  res.json({ items: await layersService.listLayers() });
}

/** GET /packages */
export async function listPackages(req, res) {
  res.json({ items: await packagesService.listPackages(req.user) });
}

/** GET /packages/:id */
export async function getPackage(req, res) {
  res.json(await packagesService.getPackage(req.user, req.params.id));
}

/** GET /engineers */
export async function listEngineers(req, res) {
  res.json({ items: await usersService.listEngineers(req.user, req.query.packageId) });
}
