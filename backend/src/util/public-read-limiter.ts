import { rateLimit } from 'express-rate-limit';
import { createReply } from 'portal-shared';

export const createPublicReadLimiter = () => rateLimit({
  windowMs: 60 * 1000,
  limit: 400,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    createReply(res, 429, {
      error: 'Too many requests, please try again shortly',
    });
  },
});