import { z } from 'zod';
import { eventsPath } from './modules/events/events.routes.js';
import {
  eventBodySchema,
  eventIdSchema,
  eventResponseSchema,
} from './modules/events/events.schema.js';
import { healthPath, healthStatus, livePath, readyPath } from './modules/health/health.routes.js';

export const openApiPath = '/openapi.json';
export const swaggerPath = '/swagger';

const errorSchema = z.object({
  message: z.string(),
  issues: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
});

function jsonResponse(description: string, schema: z.ZodType) {
  return {
    description,
    content: { 'application/json': { schema: z.toJSONSchema(schema) } },
  };
}

const eventResponse = jsonResponse('Event', eventResponseSchema);
const badRequest = jsonResponse('Invalid request', errorSchema);
const notFound = jsonResponse('Event not found', errorSchema);
const internalError = jsonResponse('Internal server error', errorSchema);
const bodyErrors = {
  400: badRequest,
  413: jsonResponse('Request body is too large', errorSchema),
  415: jsonResponse('Unsupported media type', errorSchema),
  500: internalError,
};
const requestBody = {
  required: true,
  content: { 'application/json': { schema: z.toJSONSchema(eventBodySchema, { io: 'input' }) } },
};
const healthy = jsonResponse('Healthy', z.object({ status: z.literal(healthStatus.ok) }));

export const openApiDocument = {
  openapi: '3.1.1',
  info: { title: 'Events API', version: '1.0.0' },
  paths: {
    [eventsPath]: {
      get: {
        tags: ['Events'],
        operationId: 'listEvents',
        summary: 'List events',
        responses: {
          200: jsonResponse('Events', z.array(eventResponseSchema)),
          500: internalError,
        },
      },
      post: {
        tags: ['Events'],
        operationId: 'createEvent',
        summary: 'Create an event',
        requestBody,
        responses: {
          201: {
            ...jsonResponse('Event created', eventResponseSchema),
            headers: { Location: { description: 'Path to the event', schema: { type: 'string' } } },
          },
          ...bodyErrors,
        },
      },
    },
    [`${eventsPath}/{id}`]: {
      parameters: [
        { name: 'id', in: 'path', required: true, schema: z.toJSONSchema(eventIdSchema) },
      ],
      get: {
        tags: ['Events'],
        operationId: 'getEvent',
        summary: 'Get an event',
        responses: { 200: eventResponse, 400: badRequest, 404: notFound, 500: internalError },
      },
      put: {
        tags: ['Events'],
        operationId: 'replaceEvent',
        summary: 'Replace an event',
        requestBody,
        responses: { 200: eventResponse, 404: notFound, ...bodyErrors },
      },
      delete: {
        tags: ['Events'],
        operationId: 'deleteEvent',
        summary: 'Delete an event',
        responses: {
          204: { description: 'Event deleted' },
          400: badRequest,
          404: notFound,
          500: internalError,
        },
      },
    },
    [healthPath + livePath]: {
      get: {
        tags: ['Health'],
        operationId: 'getLiveness',
        summary: 'Check whether the server is alive',
        responses: { 200: healthy },
      },
    },
    [healthPath + readyPath]: {
      get: {
        tags: ['Health'],
        operationId: 'getReadiness',
        summary: 'Check whether event storage is ready',
        responses: {
          200: healthy,
          503: jsonResponse(
            'Event storage is unavailable',
            z.object({ status: z.literal(healthStatus.notReady) }),
          ),
        },
      },
    },
  },
};
