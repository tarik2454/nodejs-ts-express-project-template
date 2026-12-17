import { randomUUID } from 'node:crypto';
import { open, readFile, rename, rm } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import HttpError from '../../common/helpers/http-error.js';
import { storedEventsSchema, toIsoEventDate } from './events.schema.js';
import type { Event, EventBody } from './events.schema.js';

function asResponse(event: Event): Event {
  return { ...event, date: toIsoEventDate(event.date) };
}

function findEventIndex(events: Event[], id: string): number {
  const index = events.findIndex(event => event.id === id);
  if (index === -1) {
    throw new HttpError(404, 'Event not found');
  }
  return index;
}

async function writeEvents(filePath: string, events: Event[]) {
  const contents = JSON.stringify(events, null, 2) + '\n';
  const temporaryPath = join(dirname(filePath), `.${basename(filePath)}.${randomUUID()}.tmp`);
  const file = await open(temporaryPath, 'wx', 0o600);

  try {
    try {
      await file.writeFile(contents, 'utf8');
    } finally {
      await file.close();
    }
    await rename(temporaryPath, filePath);
  } catch (error) {
    await rm(temporaryPath, { force: true }).catch(cleanupError => {
      console.error('Could not remove temporary events file:', cleanupError);
    });
    throw error;
  }
}

export function createEventsService(filePath: string) {
  let pendingWrite = Promise.resolve();

  async function readEvents(): Promise<Event[]> {
    const contents: unknown = JSON.parse(await readFile(filePath, 'utf8'));
    return storedEventsSchema.parse(contents);
  }

  function mutate<T>(change: (events: Event[]) => T): Promise<T> {
    // Keep each read-modify-write operation in this process together.
    const result = pendingWrite.then(async () => {
      const events = await readEvents();
      const value = change(events);
      await writeEvents(filePath, events);
      return value;
    });
    pendingWrite = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  return {
    async checkReadiness() {
      await readEvents();
    },

    async list() {
      return (await readEvents()).map(asResponse);
    },

    async get(id: string) {
      const event = (await readEvents()).find(item => item.id === id);
      if (!event) {
        throw new HttpError(404, 'Event not found');
      }
      return asResponse(event);
    },

    create(body: EventBody) {
      return mutate(events => {
        const event = { id: randomUUID(), ...body };
        events.push(event);
        return event;
      });
    },

    replace(id: string, body: EventBody) {
      return mutate(events => {
        const index = findEventIndex(events, id);
        const event = { id, ...body };
        events[index] = event;
        return event;
      });
    },

    remove(id: string) {
      return mutate(events => {
        events.splice(findEventIndex(events, id), 1);
      });
    },
  };
}

export type EventsService = ReturnType<typeof createEventsService>;
