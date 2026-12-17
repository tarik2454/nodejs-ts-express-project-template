import type { Request } from 'express';
import type { ZodType } from 'zod';
import HttpError from './http-error.js';

export function parseInput<T>(schema: ZodType<T>, input: unknown, message: string): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const issues = parsed.error.issues.map(issue => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    throw new HttpError(400, message, issues);
  }

  return parsed.data;
}

export function validateBody<T>(schema: ZodType<T>, req: Request, message: string): T {
  if (req.is('application/json') === false) {
    throw new HttpError(415, 'Expected application/json');
  }
  return parseInput(schema, req.body, message);
}
