import { resolve } from 'node:path';
import { z } from 'zod';

const originSchema = z.httpUrl().refine(value => new URL(value).origin === value, {
  message: 'Enter an HTTP origin without a path, query, or trailing slash',
});

const envSchema = z.object({
  HOST: z.string().trim().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  CORS_ORIGINS: z
    .string()
    .default('')
    .transform(value =>
      value
        .split(',')
        .map(origin => origin.trim())
        .filter(Boolean),
    )
    .pipe(z.array(originSchema)),
  EVENTS_FILE: z.string().trim().min(1).optional(),
});

export function readConfig(environment: NodeJS.ProcessEnv = process.env) {
  const parsed = envSchema.safeParse(environment);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map(issue => `${issue.path.join('.')}: ${issue.message}`)
      .join(', ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  const env = parsed.data;
  return {
    host: env.HOST,
    port: env.PORT,
    production: env.NODE_ENV === 'production',
    corsOrigins: env.CORS_ORIGINS,
    eventsFile: resolve(env.EVENTS_FILE ?? 'db/events.json'),
  };
}
