import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { errorHandler } from './common/errorHandler.js';
import { logger } from './common/logger.js';
import { notFound } from './common/notFound.js';
import { requestId } from './common/requestId.js';
import { config } from './config.js';
import { adminRoutes } from './modules/admin/admin.routes.js';
import { attachmentRoutes } from './modules/attachments/attachments.routes.js';
import { createAuthRoutes } from './modules/auth/auth.routes.js';
import { healthRoutes } from './modules/health/health.routes.js';
import { lookupRoutes } from './modules/lookups/lookups.routes.js';
import { planRoutes } from './modules/plans/plans.routes.js';
import { progressRoutes } from './modules/progress/progress.routes.js';
import { rfiRoutes } from './modules/rfi/rfi.routes.js';
import { variantRoutes } from './modules/variant/variant.routes.js';
import { meRoutes } from './modules/users/users.routes.js';

/** nginx (or the Vite proxy) is the one proxy in front of the API; needed for req.ip. */
const PROXY_HOPS = 1;

/** Builds the router holding every /api/v1 feature. */
function createApiRouter() {
  const router = express.Router();
  router.use('/health', healthRoutes);
  router.use('/auth', createAuthRoutes());
  router.use('/me', meRoutes);
  // Routers without a path come first, so their routes below /rfis and /packages do not run the
  // login check twice.
  router.use(attachmentRoutes);
  router.use(lookupRoutes);
  router.use(variantRoutes);
  router.use('/rfis', rfiRoutes);
  router.use('/packages', progressRoutes);
  router.use('/plans', planRoutes);
  router.use('/admin', adminRoutes);
  return router;
}

/**
 * Builds the Express app without listening, so tests can import it.
 * @returns {express.Express}
 */
export function createApp() {
  const app = express();
  app.set('trust proxy', PROXY_HOPS);

  app.use(requestId);
  app.use(pinoHttp({ logger, genReqId: (req) => req.id }));
  app.use(helmet());
  app.use(cors({ origin: config.WEB_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use('/api/v1', createApiRouter());
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
