import type { Request, Response } from 'express';
import { parseInput, validateBody } from '../../common/helpers/validate-request.js';
import { eventBodySchema, eventIdSchema } from './events.schema.js';
import type { EventsService } from './events.service.js';

function readEventId(req: Request): string {
  return parseInput(eventIdSchema, req.params.id, 'Invalid event ID');
}

function readEventBody(req: Request) {
  return validateBody(eventBodySchema, req, 'Invalid event body');
}

export function createEventsController(events: EventsService) {
  return {
    async list(_req: Request, res: Response) {
      res.json(await events.list());
    },

    async get(req: Request, res: Response) {
      res.json(await events.get(readEventId(req)));
    },

    async create(req: Request, res: Response) {
      const event = await events.create(readEventBody(req));
      res.location(`${req.baseUrl}/${event.id}`).status(201).json(event);
    },

    async replace(req: Request, res: Response) {
      const event = await events.replace(readEventId(req), readEventBody(req));
      res.json(event);
    },

    async remove(req: Request, res: Response) {
      await events.remove(readEventId(req));
      res.status(204).end();
    },
  };
}
