import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import swaggerUi from 'swagger-ui-express';
import { errorHandler } from './common/helpers/error-handler.js';
import { createEventsRouter, eventsPath } from './modules/events/events.routes.js';
import { createEventsService } from './modules/events/events.service.js';
import { createHealthRouter, healthPath } from './modules/health/health.routes.js';
import { openApiDocument, openApiPath, swaggerPath } from './openapi.js';

type AppOptions = {
  eventsFile: string;
  corsOrigins?: string[];
  production?: boolean;
};

export function createApp({ eventsFile, corsOrigins = [], production = false }: AppOptions) {
  const app = express();
  app.disable('x-powered-by');
  app.use(
    helmet({
      strictTransportSecurity: production,
      contentSecurityPolicy: production
        ? undefined
        : { directives: { upgradeInsecureRequests: null } },
    }),
  );
  app.use(morgan('tiny'));

  if (corsOrigins.length > 0) {
    app.use(
      cors({
        origin: corsOrigins,
        methods: ['GET', 'HEAD', 'POST', 'PUT', 'DELETE'],
        allowedHeaders: ['Content-Type'],
        exposedHeaders: ['Location'],
      }),
    );
  }

  const events = createEventsService(eventsFile);
  app.use(healthPath, createHealthRouter(events.checkReadiness));

  if (!production) {
    app.get(openApiPath, (_req, res) => {
      res.json(openApiDocument);
    });
    app.use(
      swaggerPath,
      swaggerUi.serve,
      swaggerUi.setup(null, {
        swaggerOptions: { url: openApiPath, validatorUrl: null },
      }),
    );
  }

  app.use(express.json({ limit: '100kb' }));
  app.use([eventsPath, '/api/contacts'], createEventsRouter(events));

  app.use((_req, res) => {
    res.status(404).json({ message: 'Route not found' });
  });
  app.use(errorHandler);

  return app;
}
