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
import { healthRoutes } from './modules/health/health.routes.js';

/** Builds the router holding every /api/v1 feature. */
function createApiRouter() {
  const router = express.Router();
  router.use('/health', healthRoutes);
  return router;
}

/**
 * Builds the Express app without listening, so tests can import it.
 * @returns {express.Express}
 */
export function createApp() {
  const app = express();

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
