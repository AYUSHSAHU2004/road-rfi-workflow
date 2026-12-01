import { ROLES } from '@rfi/shared';
import { Router } from 'express';
import { requireAuth, requireRole } from '../../common/auth.js';
import { notFound } from '../../common/notFound.js';
import { idParamsSchema } from '../../common/schemas.js';
import { validate } from '../../common/validate.js';
import { config } from '../../config.js';
import * as controller from './admin.controller.js';
import * as schemas from './admin.schemas.js';

const withBody = (body) => validate({ body });
const withId = validate({ params: idParamsSchema });
const withIdAnd = (body) => validate({ params: idParamsSchema, body });

/** Middleware: hides a route unless DEMO_MODE is on. */
function demoOnly(req, res, next) {
  if (config.DEMO_MODE) next();
  else notFound(req, res, next);
}

export const adminRoutes = Router();

adminRoutes.use(requireAuth, requireRole(ROLES.ADMIN));

adminRoutes
  .route('/companies')
  .get(controller.listCompanies)
  .post(withBody(schemas.createCompanySchema), controller.createCompany);
adminRoutes.put('/companies/:id', withIdAnd(schemas.updateCompanySchema), controller.updateCompany);

adminRoutes
  .route('/packages')
  .get(controller.listPackages)
  .post(withBody(schemas.createPackageSchema), controller.createPackage);
adminRoutes.put('/packages/:id', withIdAnd(schemas.updatePackageSchema), controller.updatePackage);

adminRoutes
  .route('/layers')
  .get(controller.listLayers)
  .post(withBody(schemas.addLayerSchema), controller.addLayer);
adminRoutes.put('/layers/:id', withIdAnd(schemas.updateLayerSchema), controller.updateLayer);

adminRoutes
  .route('/users')
  .get(validate({ query: schemas.usersQuerySchema }), controller.listUsers)
  .post(withBody(schemas.createUserSchema), controller.createUser);
adminRoutes.put('/users/:id', withIdAnd(schemas.updateUserSchema), controller.updateUser);
adminRoutes.put(
  '/users/:id/packages',
  withIdAnd(schemas.assignPackagesSchema),
  controller.assignPackages,
);
adminRoutes.post('/users/:id/reset-password', withId, controller.resetPassword);

adminRoutes.get('/audit', validate({ query: schemas.auditQuerySchema }), controller.listAudit);

adminRoutes.post('/reset-demo', demoOnly, withBody(schemas.resetDemoSchema), controller.reset);
