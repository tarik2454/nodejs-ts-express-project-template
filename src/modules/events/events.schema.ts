import { z } from 'zod';

const isoDate = z.iso.date();
const legacyDatePattern = /^(\d{2})\/(\d{2})\/(\d{4})$/;

export function toIsoEventDate(date: string): string {
  return date.replace(legacyDatePattern, '$3-$1-$2');
}

const legacyDate = z
  .string()
  .regex(legacyDatePattern)
  .refine(date => isoDate.safeParse(toIsoEventDate(date)).success, {
    message: 'Invalid calendar date',
  });

const fields = {
  title: z.string().trim().min(1).max(200),
  img: z.httpUrl().max(2048),
  description: z.string().trim().min(1).max(10000),
  tags: z.array(z.string().trim().min(1).max(80)).max(30),
};

export const eventIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
export const eventBodySchema = z.strictObject({ ...fields, date: isoDate });
export const eventResponseSchema = eventBodySchema.extend({ id: eventIdSchema });

const storedEventSchema = z.strictObject({
  id: eventIdSchema,
  ...fields,
  date: z.union([isoDate, legacyDate]),
});

export const storedEventsSchema = z.array(storedEventSchema);

export type EventBody = z.infer<typeof eventBodySchema>;
export type Event = z.infer<typeof storedEventsSchema>[number];
