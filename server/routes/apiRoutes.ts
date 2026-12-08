import { Router } from 'express';
import {
  analyzeIssueController,
  assistantQueryController,
  getHealthController,
  validateTransitionController,
} from '../controllers/aiController.ts';
import { aiRateLimiter, apiRateLimiter } from '../middleware/errorHandler.ts';

export function createApiRouter(): Router {
  const router = Router();

  router.use(apiRateLimiter);

  router.get('/health', getHealthController);
  router.post('/ai/analyze-issue', aiRateLimiter, analyzeIssueController);
  router.post('/issues/validate-transition', validateTransitionController);
  router.post('/assistant/query', aiRateLimiter, assistantQueryController);

  router.use((_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  return router;
}
