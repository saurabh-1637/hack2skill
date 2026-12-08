import { Type } from '@google/genai';
import { z } from 'zod';
import type { AssistantResponse } from '../../src/types/campus.ts';
import { CATEGORIES, DEPARTMENTS, FIELD_LIMITS } from '../config/constants.ts';
import type { AnalyzeIssueInput, AssistantQueryInput } from '../validators/issueSchemas.ts';

export const GeminiAnalysisOutputSchema = z.object({
  detectedCategory: z.enum(CATEGORIES),
  conciseSummary: z.string().trim().min(10).max(FIELD_LIMITS.aiSummaryMax),
  recommendedDepartment: z.enum(DEPARTMENTS),
  departmentReason: z.string().trim().min(10).max(300),
  actionRecommendation: z.string().trim().min(10).max(FIELD_LIMITS.aiRecommendationMax),
  safetyEscalationRequired: z.boolean(),
  safetyNote: z.string().trim().max(300).nullable().optional(),
});

export const GeminiAssistantOutputSchema = z.object({
  answer: z.string().trim().min(10).max(2000),
  highlights: z.array(z.string().trim().max(240)).max(5),
  referencedIssueIds: z.array(z.string().trim().max(FIELD_LIMITS.idMax)).max(8),
});

export const ISSUE_ANALYSIS_RESPONSE_SCHEMA = {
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
      description:
        'True if the report describes an immediate physical, electrical, fire, or chemical hazard.',
    },
    safetyNote: {
      type: Type.STRING,
      description:
        'Optional brief note explaining the safety check required by a human supervisor.',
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
};

export const ASSISTANT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    answer: {
      type: Type.STRING,
      description:
        'Direct, factual operational answer citing exact counts and locations from the dataset.',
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
};

/**
 * Formats an incoming campus issue report into structured prompt content
 * (including inline multimodal image data when attached).
 */
export function buildIssueAnalysisContents(input: AnalyzeIssueInput) {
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

  if (!input.imageAttachment) {
    return promptText;
  }

  return {
    parts: [
      {
        inlineData: {
          mimeType: input.imageAttachment.mimeType,
          data: input.imageAttachment.base64Data,
        },
      },
      { text: promptText },
    ],
  };
}

/**
 * Serializes the compact live workspace dataset and admin query for grounded
 * operational reasoning without leaking unrelated records.
 */
export function buildAssistantPrompt(input: AssistantQueryInput): string {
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

  return [
    `Administrator question: ${input.question}`,
    `Dataset summary: ${input.issues.length} total issues (${userCount} user-submitted, ${sampleCount} demonstration sample), ${openCount} currently open.`,
    `Exact records JSON:\n${JSON.stringify(compactDataset)}`,
    'Answer strictly using the exact records above. Cite real counts, departments, buildings, and issue IDs. Never invent numbers or claim an external action was executed.',
  ].join('\n\n');
}

/**
 * Generates an exact quantitative operational answer strictly from live records
 * when Gemini is unconfigured or temporarily unavailable.
 */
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
  } else if (
    q.includes('attention') ||
    q.includes('critical') ||
    q.includes('urgent') ||
    q.includes('priority')
  ) {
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
