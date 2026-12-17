import { Router } from 'express';

export const healthPath = '/health';
export const livePath = '/live';
export const readyPath = '/ready';
export const healthStatus = { ok: 'ok', notReady: 'not_ready' } as const;

export function createHealthRouter(checkReadiness: () => Promise<void>) {
  const router = Router();

  router.get(livePath, (_req, res) => {
    res.json({ status: healthStatus.ok });
  });

  router.get(readyPath, async (_req, res) => {
    try {
      await checkReadiness();
    } catch {
      res.status(503).json({ status: healthStatus.notReady });
      return;
    }

    res.json({ status: healthStatus.ok });
  });

  return router;
}
