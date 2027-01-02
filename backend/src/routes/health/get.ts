import { Router } from 'express';
import { createReply } from 'portal-shared';

const router = Router();

router.get('/health', async (req, res) => {
  const { db } = req.app.locals;

  try {
    await db.query('SELECT 1');
  } catch (err) {
    console.error('Health check: database query failed', err);
    return createReply(res, 503, { error: 'Database unavailable' });
  }

  return createReply(res, 200, { data: { ok: true } });
});

export default router;
