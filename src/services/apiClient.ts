import type {
  AffectedScope,
  AssistantResponse,
  CampusIssue,
  DepartmentName,
  IssueAnalysisResponse,
  IssueCategory,
  IssueStatus,
  UrgencyLevel,
} from '../types/campus';

export interface HealthStatus {
  status: string;
  service: string;
  aiProvider: string;
  geminiConfigured: boolean;
  timestamp: string;
}

export async function fetchApiHealth(): Promise<HealthStatus> {
  const res = await fetch('/api/health');
  if (!res.ok) {
    throw new Error(`Health check failed with status ${res.status}`);
  }
  return res.json();
}

export async function analyzeIssueViaApi(payload: {
  title: string;
  description: string;
  location: string;
  category: IssueCategory;
  urgency: UrgencyLevel;
  affectedScope: AffectedScope;
  existingIssues: CampusIssue[];
  imageAttachment?: {
    fileName: string;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
    base64Data: string;
  };
}): Promise<IssueAnalysisResponse> {
  const compactExisting = payload.existingIssues.slice(0, 80).map((issue) => ({
    id: issue.id,
    title: issue.title,
    description: issue.description,
    location: issue.location,
    category: issue.category,
    status: issue.status,
  }));

  const res = await fetch('/api/ai/analyze-issue', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: payload.title,
      description: payload.description,
      location: payload.location,
      category: payload.category,
      urgency: payload.urgency,
      affectedScope: payload.affectedScope,
      existingIssues: compactExisting,
      imageAttachment: payload.imageAttachment,
    }),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.error || `Issue analysis failed (${res.status})`);
  }

  return res.json();
}

export async function validateTransitionViaApi(payload: {
  currentStatus: IssueStatus;
  nextStatus: IssueStatus;
  assignedDepartment: DepartmentName;
  resolutionNotes: string;
}): Promise<{ valid: boolean; error?: string }> {
  const res = await fetch('/api/issues/validate-transition', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { valid: false, error: body.error || 'Invalid status transition' };
  }
  return { valid: true };
}

export async function queryAssistantViaApi(
  question: string,
  issues: CampusIssue[]
): Promise<AssistantResponse> {
  const snapshot = issues.slice(0, 120).map((i) => ({
    id: i.id,
    title: i.title,
    location: i.location,
    category: i.category,
    priority: i.priority,
    priorityScore: i.priorityScore,
    status: i.status,
    assignedDepartment: i.assignedDepartment,
    dataOrigin: i.dataOrigin,
    createdAt: i.createdAt,
    resolvedAt: i.resolvedAt,
  }));

  const res = await fetch('/api/assistant/query', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question, issues: snapshot }),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.error || `Assistant query failed (${res.status})`);
  }

  return res.json();
}
