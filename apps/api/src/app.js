import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { pinoHttp } from 'pino-http';
import { AppError } from './common/errors.js';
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

const HEALTH_PATH = '/api/v1/health';

const RATE_WINDOW_MS = 60_000;

/** Limits requests per IP address on the whole API; the health check is not counted. */
function createApiLimiter(limit) {
  return rateLimit({
    limit,
    windowMs: RATE_WINDOW_MS,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.path === '/health',
    handler: () => {
      throw new AppError(429, 'TOO_MANY_REQUESTS', 'Too many requests. Please wait a minute.');
    },
  });
}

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
 * @param {{ apiRateLimit?: number }} [options] requests per minute and IP on /api/v1
 * @returns {express.Express}
 */
export function createApp({ apiRateLimit = config.API_RATE_LIMIT } = {}) {
  const app = express();
  app.set('trust proxy', PROXY_HOPS);

  app.use(requestId);
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => req.id,
      // The Docker health check calls it every 10 s.
      autoLogging: { ignore: (req) => req.url === HEALTH_PATH },
    }),
  );
  app.use(helmet());
  app.use(cors({ origin: config.WEB_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use('/api/v1', createApiLimiter(apiRateLimit), createApiRouter());
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
