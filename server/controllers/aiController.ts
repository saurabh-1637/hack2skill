import type { NextFunction, Request, Response } from 'express';
import {
  analyzeIssueWithAI,
  isGeminiConfigured,
  queryAssistantWithAI,
} from '../services/geminiService.ts';
import {
  AnalyzeIssueRequestSchema,
  AssistantQueryRequestSchema,
  ValidateTransitionRequestSchema,
} from '../validators/issueSchemas.ts';

export function getHealthController(_req: Request, res: Response): void {
  res.json({
    status: 'ok',
    service: 'campusmind-api',
    aiProvider: isGeminiConfigured() ? 'gemini-4-hydrogen' : 'deterministic-fallback',
    geminiConfigured: isGeminiConfigured(),
    timestamp: new Date().toISOString(),
  });
}

export async function analyzeIssueController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const validatedInput = AnalyzeIssueRequestSchema.parse(req.body);
    const analysis = await analyzeIssueWithAI(validatedInput);
    res.json(analysis);
  } catch (err) {
    next(err);
  }
}

export function validateTransitionController(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  try {
    const validated = ValidateTransitionRequestSchema.parse(req.body);

    if (
      validated.currentStatus === 'Closed' &&
      validated.nextStatus !== 'Under Review'
    ) {
      res.status(400).json({
        error: 'Closed issues are locked and must first be reopened to Under Review before saving changes.',
      });
      return;
    }

    if (
      (validated.nextStatus === 'Resolved' || validated.nextStatus === 'Closed') &&
      validated.resolutionNotes.trim().length < 5
    ) {
      res.status(400).json({
        error: 'Please provide resolution notes (at least 5 characters) before marking an issue Resolved or Closed.',
      });
      return;
    }

    res.json({
      valid: true,
      normalizedStatus: validated.nextStatus,
      assignedDepartment: validated.assignedDepartment,
      resolutionNotes: validated.resolutionNotes,
    });
  } catch (err) {
    next(err);
  }
}

export async function assistantQueryController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const validated = AssistantQueryRequestSchema.parse(req.body);
    const result = await queryAssistantWithAI(validated);
    res.json(result);
  } catch (err) {
    next(err);
  }
}
