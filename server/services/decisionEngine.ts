import type {
  AffectedScope,
  DepartmentName,
  IssueAnalysisResponse,
  IssueCategory,
  IssueStatus,
  PriorityFactor,
  PriorityLevel,
  UrgencyLevel,
} from '../../src/types/campus.ts';
import { FIELD_LIMITS } from '../config/constants.ts';
import {
  buildBigrams,
  findDuplicateCandidates,
  jaccardSimilarity,
  tokenizeText,
} from './duplicateMatcher.ts';
import {
  CATEGORY_KEYWORDS,
  CATEGORY_POINTS,
  HIGH_RISK_MODIFIERS,
  SAFETY_OVERRIDE_TERMS,
  SCOPE_POINTS,
  URGENCY_POINTS,
} from './triageConstants.ts';

export { buildBigrams, findDuplicateCandidates, jaccardSimilarity, tokenizeText };

export function containsKeyword(text: string, keyword: string): boolean {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern =
    keyword.length <= 3 ? `\\b${escaped}\\b` : `\\b${escaped}`;
  return new RegExp(pattern, 'i').test(text);
}

export function detectCategoryDeterministic(
  title: string,
  description: string,
  reportedCategory: IssueCategory
): IssueCategory {
  const combined = `${title} ${description}`;
  let bestCategory: IssueCategory = reportedCategory;
  let bestScore = 0;

  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS) as [
    Exclude<IssueCategory, 'Other'>,
    string[],
  ][]) {
    let matches = 0;
    for (const kw of keywords) {
      if (containsKeyword(combined, kw)) {
        matches += kw.includes(' ') ? 2 : 1;
      }
    }
    if (matches > bestScore) {
      bestScore = matches;
      bestCategory = category;
    }
  }

  // Only override reporter category if deterministic signal is strong (>= 2 keyword hits) or reporter picked 'Other'
  if (reportedCategory === 'Other' && bestScore >= 1) {
    return bestCategory;
  }
  if (bestScore >= 2) {
    return bestCategory;
  }
  return reportedCategory;
}

export function recommendDepartmentDeterministic(
  category: IssueCategory,
  title: string,
  description: string,
  location: string
): { department: DepartmentName; reason: string } {
  const text = `${title} ${description} ${location}`;

  if (category === 'Internet and Wi-Fi') {
    return {
      department: 'IT Support',
      reason: 'Network connectivity, Wi-Fi access points, and campus LAN faults route to IT Support.',
    };
  }
  if (category === 'Electricity') {
    return {
      department: 'Electrical Maintenance',
      reason: 'Power distribution, circuit breakers, lighting, and outlet faults route to Electrical Maintenance.',
    };
  }
  if (category === 'Laboratory') {
    return {
      department: 'Laboratory Management',
      reason: 'Specialized laboratory instruments, fume hoods, and bench utilities route to Laboratory Management.',
    };
  }
  if (category === 'Cleaning') {
    return {
      department: 'Housekeeping',
      reason: 'Sanitation, spill cleanup, waste handling, and facility hygiene route to Housekeeping.',
    };
  }
  if (category === 'Classroom equipment') {
    if (
      containsKeyword(text, 'projector') ||
      containsKeyword(text, 'hdmi') ||
      containsKeyword(text, 'audio') ||
      containsKeyword(text, 'microphone') ||
      containsKeyword(text, 'smartboard') ||
      containsKeyword(text, 'av')
    ) {
      return {
        department: 'IT Support',
        reason: 'Classroom audiovisual, projection, and smart-podium equipment is maintained by IT Support.',
      };
    }
    return {
      department: 'Infrastructure',
      reason: 'Physical classroom fixtures, seating, and furniture repairs route to Infrastructure.',
    };
  }
  if (category === 'Safety') {
    if (
      containsKeyword(text, 'electrical') ||
      containsKeyword(text, 'spark') ||
      containsKeyword(text, 'wire')
    ) {
      return {
        department: 'Electrical Maintenance',
        reason: 'Electrical hazard detected; routed to Electrical Maintenance with Administration escalation.',
      };
    }
    if (
      containsKeyword(text, 'chemical') ||
      containsKeyword(text, 'lab') ||
      containsKeyword(text, 'fume')
    ) {
      return {
        department: 'Laboratory Management',
        reason: 'Laboratory safety hazard detected; routed to Laboratory Management for immediate containment.',
      };
    }
    return {
      department: 'Administration',
      reason: 'Campus safety, emergency egress, and security incidents route directly to Administration.',
    };
  }
  if (category === 'Infrastructure') {
    return {
      department: 'Infrastructure',
      reason: 'Structural, plumbing, HVAC, and building envelope repairs route to Infrastructure.',
    };
  }

  return {
    department: 'Administration',
    reason: 'General operational requests route to Administration for triage and assignment.',
  };
}

export function calculatePriorityDeterministic(params: {
  urgency: UrgencyLevel;
  affectedScope: AffectedScope;
  category: IssueCategory;
  title: string;
  description: string;
}): {
  priority: PriorityLevel;
  priorityScore: number;
  priorityRationale: string;
  priorityBreakdown: PriorityFactor[];
  safetyNotice: string | null;
} {
  const combined = `${params.title} ${params.description}`;

  const urgencyPts = URGENCY_POINTS[params.urgency];
  const scopePts = SCOPE_POINTS[params.affectedScope];
  const categoryPts = CATEGORY_POINTS[params.category];

  const matchedSignals = HIGH_RISK_MODIFIERS.filter((term) => containsKeyword(combined, term));
  const modifierPts = Math.min(15, matchedSignals.length * 5);

  const rawScore = urgencyPts + scopePts + categoryPts + modifierPts;
  const priorityScore = Math.min(100, Math.max(0, rawScore));

  let priority: PriorityLevel = 'Low';
  if (priorityScore >= 75) {
    priority = 'Critical';
  } else if (priorityScore >= 52) {
    priority = 'High';
  } else if (priorityScore >= 30) {
    priority = 'Medium';
  }

  const triggeredSafety = SAFETY_OVERRIDE_TERMS.filter((term) => containsKeyword(combined, term));
  let safetyNotice: string | null = null;
  if (params.category === 'Safety' || triggeredSafety.length > 0) {
    safetyNotice =
      'Potential safety hazard flagged by rule engine. Human supervisor review is mandatory before closing or downgrading priority.';
    if (priority === 'Low' || priority === 'Medium') {
      priority = 'High';
    }
  }

  const priorityBreakdown: PriorityFactor[] = [
    {
      label: 'Reporter Urgency',
      points: urgencyPts,
      maxPoints: 40,
      detail: `${params.urgency} urgency declared`,
    },
    {
      label: 'Operational Scope',
      points: scopePts,
      maxPoints: 25,
      detail: `${params.affectedScope} impact radius`,
    },
    {
      label: 'Category Risk Weight',
      points: categoryPts,
      maxPoints: 20,
      detail: `${params.category} operational criticality`,
    },
    {
      label: 'Hazard & Disruption Signals',
      points: modifierPts,
      maxPoints: 15,
      detail:
        matchedSignals.length > 0
          ? `Detected keywords: ${matchedSignals.slice(0, 3).join(', ')}`
          : 'No acute hazard keywords detected',
    },
  ];

  const priorityRationale = `Score ${priorityScore}/100 (${priority}): Urgency ${urgencyPts}/40 + Scope ${scopePts}/25 + Category ${categoryPts}/20 + Signals ${modifierPts}/15.`;

  return {
    priority,
    priorityScore,
    priorityRationale: priorityRationale.slice(0, FIELD_LIMITS.priorityRationaleMax),
    priorityBreakdown,
    safetyNotice,
  };
}

export function buildDeterministicSummary(
  title: string,
  description: string,
  location: string,
  affectedScope: AffectedScope
): string {
  const firstSentence = description
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?])\s+/)[0];
  const core = firstSentence && firstSentence.length >= 20 ? firstSentence : title;
  const summary = `${location} (${affectedScope}): ${core}`;
  return summary.slice(0, FIELD_LIMITS.aiSummaryMax);
}

export function buildDeterministicRecommendation(
  department: DepartmentName,
  category: IssueCategory,
  priority: PriorityLevel,
  location: string
): string {
  const actionMap: Record<DepartmentName, string> = {
    'IT Support': `Dispatch network/AV technician to ${location} to verify access point telemetry, switch uplink, or classroom podium hardware.`,
    'Electrical Maintenance': `Inspect distribution panel, circuit breakers, and load stability at ${location}; isolate affected circuit if sparking or overheating is observed.`,
    Infrastructure: `Schedule facilities engineer inspection at ${location} to assess structural, HVAC, or plumbing containment and prevent secondary damage.`,
    Housekeeping: `Assign sanitation crew to ${location} for containment, deep cleaning, and restocking verification.`,
    'Laboratory Management': `Notify lab safety coordinator for ${location} to verify equipment interlocks, ventilation airflow, and bench containment.`,
    Administration: `Escalate to campus operations duty officer for ${location} coordination, access control check, and occupant safety advisory.`,
  };

  const slaPrefix =
    priority === 'Critical'
      ? 'Immediate dispatch required. '
      : priority === 'High'
        ? 'Same-shift response advised. '
        : '';

  return `${slaPrefix}${actionMap[department]} (Category: ${category}).`.slice(
    0,
    FIELD_LIMITS.aiRecommendationMax
  );
}

export function runDeterministicAnalysis(input: {
  title: string;
  description: string;
  location: string;
  category: IssueCategory;
  urgency: UrgencyLevel;
  affectedScope: AffectedScope;
  existingIssues: Array<{
    id: string;
    title: string;
    description?: string;
    location: string;
    category: IssueCategory;
    status: IssueStatus;
  }>;
}): IssueAnalysisResponse {
  const detectedCategory = detectCategoryDeterministic(
    input.title,
    input.description,
    input.category
  );

  const deptRec = recommendDepartmentDeterministic(
    detectedCategory,
    input.title,
    input.description,
    input.location
  );

  const priorityEval = calculatePriorityDeterministic({
    urgency: input.urgency,
    affectedScope: input.affectedScope,
    category: detectedCategory,
    title: input.title,
    description: input.description,
  });

  const duplicateCandidates = findDuplicateCandidates(
    {
      title: input.title,
      description: input.description,
      location: input.location,
      category: detectedCategory,
    },
    input.existingIssues
  );

  return {
    detectedCategory,
    categoryChanged: detectedCategory !== input.category,
    conciseSummary: buildDeterministicSummary(
      input.title,
      input.description,
      input.location,
      input.affectedScope
    ),
    recommendedDepartment: deptRec.department,
    departmentReason: deptRec.reason,
    priority: priorityEval.priority,
    priorityScore: priorityEval.priorityScore,
    priorityRationale: priorityEval.priorityRationale,
    priorityBreakdown: priorityEval.priorityBreakdown,
    actionRecommendation: buildDeterministicRecommendation(
      deptRec.department,
      detectedCategory,
      priorityEval.priority,
      input.location
    ),
    safetyNotice: priorityEval.safetyNotice,
    duplicateCandidates,
    analysisSource: 'fallback',
  };
}
