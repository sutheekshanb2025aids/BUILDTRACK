import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { resources } from './config/resources.js';
import healthRoutes from './routes/health.routes.js';
import authRoutes from './routes/auth.routes.js';
import platformRoutes from './routes/platform.routes.js';
import projectRoutes from './routes/project.routes.js';
import { createResourceRouter } from './routes/resource.routes.js';
import { requestContext } from './middlewares/requestContext.js';
import { notFoundHandler } from './middlewares/notFound.middleware.js';
import { errorHandler } from './middlewares/error.middleware.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors({
    origin: env.CLIENT_ORIGIN,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID'],
  }));
  app.use(requestContext);
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));

  app.use('/api/v1', healthRoutes);
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/platform', platformRoutes);
  app.use('/api/v1/projects', projectRoutes);
  for (const resourceName of Object.keys(resources)) {
    if (resourceName === 'projects') continue;
    app.use(`/api/v1/${resourceName}`, createResourceRouter(resourceName));
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
