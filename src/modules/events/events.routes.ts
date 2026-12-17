import { Router } from 'express';
import { createEventsController } from './events.controller.js';
import type { EventsService } from './events.service.js';

export const eventsPath = '/api/events';

export function createEventsRouter(events: EventsService) {
  const router = Router();
  const controller = createEventsController(events);

  router.route('/').get(controller.list).post(controller.create);

  router.route('/:id').get(controller.get).put(controller.replace).delete(controller.remove);

  return router;
}
