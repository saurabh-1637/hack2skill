import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from '@google/genai';
import { z } from 'zod';
import type {
  AssistantResponse,
  IssueAnalysisResponse,
} from '../../src/types/campus.ts';
import { CATEGORIES, DEPARTMENTS, FIELD_LIMITS } from '../config/constants.ts';
import type { AnalyzeIssueInput, AssistantQueryInput } from '../validators/issueSchemas.ts';
import {
  calculatePriorityDeterministic,
  runDeterministicAnalysis,
} from './decisionEngine.ts';

const GeminiAnalysisOutputSchema = z.object({
  detectedCategory: z.enum(CATEGORIES),
  conciseSummary: z.string().trim().min(10).max(FIELD_LIMITS.aiSummaryMax),
  recommendedDepartment: z.enum(DEPARTMENTS),
  departmentReason: z.string().trim().min(10).max(300),
  actionRecommendation: z.string().trim().min(10).max(FIELD_LIMITS.aiRecommendationMax),
  safetyEscalationRequired: z.boolean(),
  safetyNote: z.string().trim().max(300).nullable().optional(),
});

const GeminiAssistantOutputSchema = z.object({
  answer: z.string().trim().min(10).max(2000),
  highlights: z.array(z.string().trim().max(240)).max(5),
  referencedIssueIds: z.array(z.string().trim().max(FIELD_LIMITS.idMax)).max(8),
});

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function isGeminiConfigured(): boolean {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
}

const PRIMARY_GEMINI_MODEL = 'gemini-4-hydrogen';
const SECONDARY_GEMINI_MODEL = 'gemini-3.1-flash-lite';
const GEMINI_CALL_TIMEOUT_MS = 10_000;

function isTransientGeminiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|ECONNRESET|ETIMEDOUT|timeout|timed out|fetch failed/i.test(
    msg
  );
}

export function formatGeminiErrorReason(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|API key not valid|PERMISSION_DENIED|\b403\b|\b400\b/i.test(raw)) {
    return 'Gemini API key rejected (400/403) — check GEMINI_API_KEY in Settings > Secrets; deterministic rule engine applied.';
  }
  if (/RESOURCE_EXHAUSTED|\b429\b/i.test(raw)) {
    return 'Gemini API quota temporarily exceeded (429); deterministic rule engine applied.';
  }
  if (/UNAVAILABLE|\b503\b|high demand/i.test(raw)) {
    return 'Gemini service is temporarily experiencing high demand (503); deterministic rule engine applied.';
  }
  if (/timeout|timed out|ETIMEDOUT/i.test(raw)) {
    return 'Gemini request timed out under load; deterministic rule engine applied.';
  }
  if (/NOT_FOUND|\b404\b/i.test(raw)) {
    return 'Configured Gemini model is unavailable (404); deterministic rule engine applied.';
  }
  return `Gemini unavailable (${raw.slice(0, 100)}); deterministic rule engine applied.`;
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Gemini request timed out (ETIMEDOUT)')), timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

async function generateWithRetryAndFallback(
  ai: GoogleGenAI,
  buildParams: (model: string) => GenerateContentParameters
): Promise<GenerateContentResponse> {
  const attempts: Array<{ model: string; delayMs: number }> = [
    { model: PRIMARY_GEMINI_MODEL, delayMs: 0 },
    { model: PRIMARY_GEMINI_MODEL, delayMs: 350 },
    { model: SECONDARY_GEMINI_MODEL, delayMs: 250 },
  ];

  let lastError: unknown;
  for (let i = 0; i < attempts.length; i += 1) {
    const attempt = attempts[i];
    if (attempt.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, attempt.delayMs));
    }
    try {
      return await withTimeout(
        ai.models.generateContent(buildParams(attempt.model)),
        GEMINI_CALL_TIMEOUT_MS
      );
    } catch (err) {
      lastError = err;
      if (!isTransientGeminiError(err)) {
        throw err;
      }
      // If primary timed out once, skip duplicate primary wait and failover directly to secondary model
      if (
        i === 0 &&
        attempt.model === PRIMARY_GEMINI_MODEL &&
        err instanceof Error &&
        err.message.includes('ETIMEDOUT')
      ) {
        i = 1;
      }
    }
  }
  throw lastError;
}

export async function analyzeIssueWithAI(
  input: AnalyzeIssueInput
): Promise<IssueAnalysisResponse> {
  const deterministic = runDeterministicAnalysis({
    title: input.title,
    description: input.description,
    location: input.location,
    category: input.category,
    urgency: input.urgency,
    affectedScope: input.affectedScope,
    existingIssues: input.existingIssues,
  });

  const ai = getGeminiClient();
  if (!ai) {
    return {
      ...deterministic,
      analysisSource: 'fallback',
      fallbackReason: 'GEMINI_API_KEY is not configured; deterministic rule engine applied.',
    };
  }

  try {
    const promptText = [
      'Analyze this campus operations report and return structured triage JSON.',
      `Title: ${input.title}`,
      `Location: ${input.location}`,
      `Reporter Category: ${input.category}`,
      `Reporter Urgency: ${input.urgency}`,
      `Affected Scope: ${input.affectedScope}`,
      `Description: ${input.description}`,
      'Choose the most accurate category from the allowed enum, summarize concisely for dispatchers, recommend the single best campus department, provide concrete next steps, and flag whether human safety escalation is needed.',
      'Do not override priority scoring; priority is governed by transparent campus rules.',
    ].join('\n');

    const contents = input.imageAttachment
      ? {
          parts: [
            {
              inlineData: {
                mimeType: input.imageAttachment.mimeType,
                data: input.imageAttachment.base64Data,
              },
            },
            { text: promptText },
          ],
        }
      : promptText;

    const response = await generateWithRetryAndFallback(ai, (model) => ({
      model,
      contents,
      config: {
        systemInstruction:
          'You are a campus facility operations triage engine. Produce factual, concise operational triage output strictly conforming to the JSON schema. Never invent data.',
        ...(model === PRIMARY_GEMINI_MODEL
          ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          : {}),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            detectedCategory: {
              type: Type.STRING,
              enum: [...CATEGORIES],
            },
            conciseSummary: {
              type: Type.STRING,
              description: 'Single-sentence operational summary under 220 characters.',
            },
            recommendedDepartment: {
              type: Type.STRING,
              enum: [...DEPARTMENTS],
            },
            departmentReason: {
              type: Type.STRING,
              description: 'Brief justification for the recommended department.',
            },
            actionRecommendation: {
              type: Type.STRING,
              description: 'Practical checklist of 1-3 immediate dispatcher actions.',
            },
            safetyEscalationRequired: {
              type: Type.BOOLEAN,
              description: 'True if the report describes an immediate physical, electrical, fire, or chemical hazard.',
            },
            safetyNote: {
              type: Type.STRING,
              description: 'Optional brief note explaining the safety check required by a human supervisor.',
            },
          },
          required: [
            'detectedCategory',
            'conciseSummary',
            'recommendedDepartment',
            'departmentReason',
            'actionRecommendation',
            'safetyEscalationRequired',
          ],
        },
      },
    }));

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      throw new Error('Empty JSON response from Gemini');
    }

    const parsedJson = JSON.parse(rawText);
    const validated = GeminiAnalysisOutputSchema.parse(parsedJson);

    // Recompute transparent deterministic priority using AI-verified category
    const priorityEval = calculatePriorityDeterministic({
      urgency: input.urgency,
      affectedScope: input.affectedScope,
      category: validated.detectedCategory,
      title: input.title,
      description: input.description,
    });

    const combinedSafetyNotice =
      priorityEval.safetyNotice ??
      (validated.safetyEscalationRequired
        ? validated.safetyNote ||
          'AI flagged a potential safety condition. Human supervisor verification is required before action or closure.'
        : null);

    return {
      detectedCategory: validated.detectedCategory,
      categoryChanged: validated.detectedCategory !== input.category,
      conciseSummary: validated.conciseSummary.slice(0, FIELD_LIMITS.aiSummaryMax),
      recommendedDepartment: validated.recommendedDepartment,
      departmentReason: validated.departmentReason,
      priority: priorityEval.priority,
      priorityScore: priorityEval.priorityScore,
      priorityRationale: priorityEval.priorityRationale,
      priorityBreakdown: priorityEval.priorityBreakdown,
      actionRecommendation: validated.actionRecommendation.slice(
        0,
        FIELD_LIMITS.aiRecommendationMax
      ),
      safetyNotice: combinedSafetyNotice,
      duplicateCandidates: deterministic.duplicateCandidates,
      analysisSource: 'gemini',
    };
  } catch (err) {
    return {
      ...deterministic,
      analysisSource: 'fallback',
      fallbackReason: formatGeminiErrorReason(err),
    };
  }
}

export function buildDeterministicAssistantAnswer(
  input: AssistantQueryInput,
  fallbackReason?: string
): AssistantResponse {
  const { question, issues } = input;
  const q = question.toLowerCase();

  if (issues.length === 0) {
    return {
      answer:
        'There are currently no issues recorded in the workspace. Submit an issue or load demonstration records in Settings to analyze operational trends.',
      highlights: ['0 issues in current dataset'],
      referencedIssueIds: [],
      source: 'fallback',
      fallbackReason,
    };
  }

  const openIssues = issues.filter(
    (item) => item.status !== 'Resolved' && item.status !== 'Closed'
  );
  const criticalOrHigh = openIssues
    .filter((item) => item.priority === 'Critical' || item.priority === 'High')
    .sort((a, b) => b.priorityScore - a.priorityScore);

  const deptCounts = new Map<string, number>();
  const locationCounts = new Map<string, number>();
  const categoryCounts = new Map<string, number>();

  for (const issue of openIssues) {
    deptCounts.set(
      issue.assignedDepartment,
      (deptCounts.get(issue.assignedDepartment) ?? 0) + 1
    );
  }
  for (const issue of issues) {
    locationCounts.set(issue.location, (locationCounts.get(issue.location) ?? 0) + 1);
    categoryCounts.set(issue.category, (categoryCounts.get(issue.category) ?? 0) + 1);
  }

  const topDept = [...deptCounts.entries()].sort((a, b) => b[1] - a[1])[0];
  const topLoc = [...locationCounts.entries()].sort((a, b) => b[1] - a[1])[0];
  const topCat = [...categoryCounts.entries()].sort((a, b) => b[1] - a[1])[0];

  const highlights: string[] = [
    `Open backlog: ${openIssues.length} of ${issues.length} total reports`,
    topDept
      ? `Highest pending department: ${topDept[0]} (${topDept[1]} open)`
      : 'No open department backlog',
    topLoc
      ? `Most reported location: ${topLoc[0]} (${topLoc[1]} reports)`
      : 'No location concentration',
    topCat
      ? `Top recurring category: ${topCat[0]} (${topCat[1]} reports)`
      : 'No category concentration',
  ];

  let answer = '';
  let referencedIssueIds: string[] = [];

  if (q.includes('department') || q.includes('workload') || q.includes('pending')) {
    const breakdown = [...deptCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([dept, count]) => `${dept} (${count})`)
      .join(', ');
    answer = topDept
      ? `${topDept[0]} currently carries the highest pending workload with ${topDept[1]} active issues out of ${openIssues.length} open campus reports. Active breakdown: ${breakdown}.`
      : 'All tracked issues are currently resolved or closed; no department has pending workload.';
    referencedIssueIds = openIssues
      .filter((i) => !topDept || i.assignedDepartment === topDept[0])
      .slice(0, 4)
      .map((i) => i.id);
  } else if (q.includes('location') || q.includes('building') || q.includes('where')) {
    const locList = [...locationCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([loc, count]) => `${loc} (${count})`)
      .join(', ');
    answer = topLoc
      ? `${topLoc[0]} has the highest report volume with ${topLoc[1]} recorded issues. Top campus hotspots: ${locList}.`
      : 'No campus location concentrations were found.';
    referencedIssueIds = issues
      .filter((i) => !topLoc || i.location === topLoc[0])
      .slice(0, 4)
      .map((i) => i.id);
  } else if (q.includes('attention') || q.includes('critical') || q.includes('urgent') || q.includes('priority')) {
    if (criticalOrHigh.length === 0) {
      answer = `There are ${openIssues.length} open issues, and none are currently rated High or Critical priority.`;
    } else {
      const topList = criticalOrHigh
        .slice(0, 3)
        .map((i) => `${i.title} (${i.location}, ${i.priority} · ${i.priorityScore}/100)`)
        .join('; ');
      answer = `${criticalOrHigh.length} open issues require priority administrative attention. Top ranked: ${topList}.`;
      referencedIssueIds = criticalOrHigh.slice(0, 5).map((i) => i.id);
    }
  } else if (q.includes('improve') || q.includes('recommend') || q.includes('prevent')) {
    answer = `Based on ${issues.length} recorded issues, preventive focus should target ${topLoc?.[0] ?? 'high-traffic buildings'} and ${topCat?.[0] ?? 'top categories'} (${topCat?.[1] ?? 0} incidents). Rebalancing temporary technician capacity toward ${topDept?.[0] ?? 'the busiest team'} (${topDept?.[1] ?? 0} open) will reduce queue aging.`;
    referencedIssueIds = criticalOrHigh.slice(0, 4).map((i) => i.id);
  } else {
    answer = `Across ${issues.length} tracked campus reports (${openIssues.length} open, ${issues.length - openIssues.length} resolved/closed), the most frequent category is ${topCat?.[0] ?? 'N/A'} (${topCat?.[1] ?? 0}), the busiest building is ${topLoc?.[0] ?? 'N/A'} (${topLoc?.[1] ?? 0}), and ${topDept?.[0] ?? 'N/A'} holds the largest active queue (${topDept?.[1] ?? 0}).`;
    referencedIssueIds = criticalOrHigh.slice(0, 4).map((i) => i.id);
  }

  return {
    answer,
    highlights,
    referencedIssueIds,
    source: 'fallback',
    fallbackReason,
  };
}

export async function queryAssistantWithAI(
  input: AssistantQueryInput
): Promise<AssistantResponse> {
  const ai = getGeminiClient();
  if (!ai) {
    return buildDeterministicAssistantAnswer(
      input,
      'GEMINI_API_KEY is not configured; analytics computed deterministically from live records.'
    );
  }

  try {
    const openCount = input.issues.filter(
      (i) => i.status !== 'Resolved' && i.status !== 'Closed'
    ).length;
    const sampleCount = input.issues.filter((i) => i.dataOrigin === 'sample').length;
    const userCount = input.issues.length - sampleCount;

    const compactDataset = input.issues.map((i) => ({
      id: i.id,
      title: i.title,
      location: i.location,
      category: i.category,
      priority: i.priority,
      priorityScore: i.priorityScore,
      status: i.status,
      assignedDepartment: i.assignedDepartment,
      dataOrigin: i.dataOrigin,
    }));

    const prompt = [
      `Administrator question: ${input.question}`,
      `Dataset summary: ${input.issues.length} total issues (${userCount} user-submitted, ${sampleCount} demonstration sample), ${openCount} currently open.`,
      `Exact records JSON:\n${JSON.stringify(compactDataset)}`,
      'Answer strictly using the exact records above. Cite real counts, departments, buildings, and issue IDs. Never invent numbers or claim an external action was executed.',
    ].join('\n\n');

    const response = await generateWithRetryAndFallback(ai, (model) => ({
      model,
      contents: prompt,
      config: {
        systemInstruction:
          'You are the CampusMind Operations Analyst. Answer administrator questions strictly from the provided campus records JSON. Be direct, quantitative, and practical. Never fabricate metrics.',
        ...(model === PRIMARY_GEMINI_MODEL
          ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
          : {}),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            answer: {
              type: Type.STRING,
              description: 'Direct, factual operational answer citing exact counts and locations from the dataset.',
            },
            highlights: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Up to 4 concise quantitative bullet insights.',
            },
            referencedIssueIds: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Issue IDs from the provided JSON that support the answer.',
            },
          },
          required: ['answer', 'highlights', 'referencedIssueIds'],
        },
      },
    }));

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      throw new Error('Empty assistant JSON response');
    }

    const parsed = GeminiAssistantOutputSchema.parse(JSON.parse(rawText));
    const validIds = new Set(input.issues.map((i) => i.id));

    return {
      answer: parsed.answer,
      highlights: parsed.highlights,
      referencedIssueIds: parsed.referencedIssueIds.filter((id) => validIds.has(id)),
      source: 'gemini',
    };
  } catch (err) {
    return buildDeterministicAssistantAnswer(input, formatGeminiErrorReason(err));
  }
}
