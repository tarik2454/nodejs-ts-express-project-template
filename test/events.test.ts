import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { AddressInfo } from 'node:net';
import type { TestContext } from 'node:test';
import { createApp } from '../src/app.js';
import { storedEventsSchema } from '../src/modules/events/events.schema.js';

const eventBody = {
  title: 'Community meetup',
  img: 'https://example.com/meetup.jpg',
  description: 'A meetup for local developers',
  tags: ['community'],
  date: '2027-01-15',
};
const seed = { id: '1', ...eventBody, date: '02/19/2024' };
const allowedOrigin = 'https://frontend.example.com';

async function setup(t: TestContext, production = false) {
  const directory = await mkdtemp(join(tmpdir(), 'express-events-test-'));
  const eventsFile = join(directory, 'events.json');
  await writeFile(eventsFile, JSON.stringify([seed]));
  const server = createServer(createApp({ eventsFile, corsOrigins: [allowedOrigin], production }));
  t.after(async () => {
    try {
      if (server.listening) {
        await new Promise<void>((resolve, reject) => {
          server.close(error => (error ? reject(error) : resolve()));
        });
      }
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  return {
    eventsFile,
    request: (path: string, init?: RequestInit) => fetch(`http://127.0.0.1:${port}${path}`, init),
  };
}

function jsonRequest(method: 'POST' | 'PUT', body: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

test('reads legacy data through both paths and returns ordinary 404 responses', async t => {
  const { request } = await setup(t);
  for (const path of ['/api/events', '/api/contacts']) {
    const response = await request(path);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), [{ ...seed, date: '2024-02-19' }]);
  }

  const missing = await request('/api/events/none');
  assert.equal(missing.status, 404);
  assert.deepEqual(await missing.json(), { message: 'Event not found' });

  const unmatched = await request('/unknown');
  assert.equal(unmatched.status, 404);
  assert.deepEqual(await unmatched.json(), { message: 'Route not found' });
});

test('creates, reads, replaces, and removes an event without changing the existing row', async t => {
  const { request, eventsFile } = await setup(t);
  const created = await request('/api/events', jsonRequest('POST', eventBody));
  assert.equal(created.status, 201);
  const event = await created.json();
  const location = created.headers.get('location');
  assert.ok(location);
  assert.equal(location, `/api/events/${event.id}`);
  assert.deepEqual(event, { id: event.id, ...eventBody });

  const single = await request(location);
  assert.equal(single.status, 200);
  assert.deepEqual(await single.json(), event);

  const updatedBody = { ...eventBody, title: 'Updated meetup' };
  const updated = await request(location, jsonRequest('PUT', updatedBody));
  assert.equal(updated.status, 200);
  assert.deepEqual(await updated.json(), { id: event.id, ...updatedBody });

  const removed = await request(location, { method: 'DELETE' });
  assert.equal(removed.status, 204);
  assert.equal(await removed.text(), '');
  assert.deepEqual(JSON.parse(await readFile(eventsFile, 'utf8')), [seed]);
});

test('rejects invalid input through the centralized error handler', async t => {
  const { request, eventsFile } = await setup(t);

  const badDate = await request(
    '/api/events',
    jsonRequest('POST', { ...eventBody, date: '2027-02-30' }),
  );
  assert.equal(badDate.status, 400);
  const validation = await badDate.json();
  assert.equal(validation.message, 'Invalid event body');
  assert.equal(validation.issues[0].path, 'date');

  const extraKey = await request(
    '/api/events',
    jsonRequest('POST', { ...eventBody, id: 'new-id' }),
  );
  assert.equal(extraKey.status, 400);

  const incomplete = await request('/api/events/1', jsonRequest('PUT', { title: 'Incomplete' }));
  assert.equal(incomplete.status, 400);

  const badId = await request('/api/events/invalid%20id');
  assert.equal(badId.status, 400);

  const malformed = await request('/api/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{',
  });
  assert.equal(malformed.status, 400);
  assert.deepEqual(await malformed.json(), { message: 'Malformed JSON body' });

  const unsupported = await request('/api/events', {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: 'plain text',
  });
  assert.equal(unsupported.status, 415);

  const tooLarge = await request(
    '/api/events',
    jsonRequest('POST', { description: 'a'.repeat(103_000) }),
  );
  assert.equal(tooLarge.status, 413);
  assert.deepEqual(JSON.parse(await readFile(eventsFile, 'utf8')), [seed]);
});

test('keeps concurrent changes and accepts writes after a failed update', async t => {
  const { request, eventsFile } = await setup(t);
  const failed = await request('/api/events/missing', jsonRequest('PUT', eventBody));
  assert.equal(failed.status, 404);

  const writes = Array.from({ length: 10 }, (_, index) => {
    const path = index % 2 === 0 ? '/api/events' : '/api/contacts';
    return request(path, jsonRequest('POST', { ...eventBody, title: `Event ${index}` }));
  });
  const responses = await Promise.all(writes);
  const created = await Promise.all(
    responses.map(async response => {
      assert.equal(response.status, 201);
      return response.json();
    }),
  );
  const saved = storedEventsSchema.parse(JSON.parse(await readFile(eventsFile, 'utf8')));
  assert.equal(saved.length, 11);
  assert.equal(new Set(created.map(event => event.id)).size, 10);
  assert.deepEqual(
    new Set(saved.slice(1).map(event => event.id)),
    new Set(created.map(event => event.id)),
  );
});

test('allows configured browser origins and uses security headers', async t => {
  const { request } = await setup(t);
  const allowed = await request('/api/events', {
    method: 'OPTIONS',
    headers: {
      Origin: allowedOrigin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'Content-Type',
    },
  });
  assert.equal(allowed.status, 204);
  assert.equal(allowed.headers.get('access-control-allow-origin'), allowedOrigin);

  const denied = await request('/api/events', { headers: { Origin: 'https://other.example.com' } });
  assert.equal(denied.headers.get('access-control-allow-origin'), null);
  assert.equal(denied.headers.get('x-powered-by'), null);
  assert.equal(denied.headers.get('x-content-type-options'), 'nosniff');
});

test('returns a generic 500 response when storage contains invalid JSON', async t => {
  const { request, eventsFile } = await setup(t);
  await writeFile(eventsFile, '{');

  const response = await request('/api/events');
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), { message: 'Internal server error' });
  assert.equal(await readFile(eventsFile, 'utf8'), '{');
});

test('reports readiness separately from liveness when event storage is unavailable', async t => {
  const { request, eventsFile } = await setup(t);
  const ready = await request('/health/ready');
  assert.equal(ready.status, 200);
  assert.deepEqual(await ready.json(), { status: 'ok' });

  await writeFile(eventsFile, '{');
  const unavailable = await request('/health/ready');
  assert.equal(unavailable.status, 503);
  assert.deepEqual(await unavailable.json(), { status: 'not_ready' });

  await rm(eventsFile);
  assert.equal((await request('/health/ready')).status, 503);
  const live = await request('/health/live');
  assert.equal(live.status, 200);
  assert.deepEqual(await live.json(), { status: 'ok' });
});

test('serves Swagger UI and the OpenAPI contract in development', async t => {
  const { request } = await setup(t);
  const swagger = await request('/swagger/');
  assert.equal(swagger.status, 200);
  assert.match(await swagger.text(), /Swagger UI/);
  const initializer = await request('/swagger/swagger-ui-init.js');
  assert.equal(initializer.status, 200);
  assert.match(await initializer.text(), /\/openapi\.json/);
  assert.equal((await request('/swagger/swagger-ui-bundle.js', { method: 'HEAD' })).status, 200);

  const description = await request('/openapi.json');
  assert.equal(description.status, 200);
  const document = await description.json();
  assert.equal(document.openapi, '3.1.1');
  const create = document.paths['/api/events'].post;
  const bodySchema = create.requestBody.content['application/json'].schema;
  assert.deepEqual(new Set(bodySchema.required), new Set(Object.keys(eventBody)));
  assert.equal(bodySchema.properties.date.format, 'date');
  assert.equal(bodySchema.additionalProperties, false);
  assert.equal(create.responses['201'].headers.Location.schema.type, 'string');
  assert.ok(document.paths['/health/ready'].get.responses['503']);
});

test('serves health checks in production and keeps API documentation local to development', async t => {
  const { request } = await setup(t, true);
  assert.equal((await request('/health/ready')).status, 200);
  assert.equal((await request('/openapi.json')).status, 404);
  assert.equal((await request('/swagger/')).status, 404);
});
