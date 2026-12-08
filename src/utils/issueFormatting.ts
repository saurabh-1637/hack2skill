import type { CSSProperties } from 'react';
import type {
  CampusIssue,
  DepartmentName,
  IssueStatus,
  OperationalNotification,
} from '../types/campus';
import { FIELD_LIMITS } from '../types/campus';

/**
 * Shared accessible tooltip styling for Recharts visualizations.
 */
export const CHART_TOOLTIP_STYLE: CSSProperties = {
  backgroundColor: 'rgba(255,255,255,0.96)',
  border: '1px solid #e2e8f0',
  borderRadius: '12px',
  fontSize: '12px',
};

/**
 * Constructs a standardized operational alert payload when a newly reported
 * issue is High/Critical priority or matches duplicate candidates.
 */
export function buildIssueNotificationPayload(params: {
  id: string;
  issueId: string;
  title: string;
  location: string;
  priority: CampusIssue['priority'];
  priorityScore: number;
  assignedDepartment: DepartmentName;
  hasDuplicates: boolean;
}): Omit<OperationalNotification, 'createdAt'> | null {
  if (
    params.priority !== 'Critical' &&
    params.priority !== 'High' &&
    !params.hasDuplicates
  ) {
    return null;
  }

  const title =
    params.priority === 'Critical'
      ? `Critical Issue: ${params.title}`.slice(0, 140)
      : params.hasDuplicates
        ? `Potential Duplicate Flagged: ${params.title}`.slice(0, 140)
        : `High Priority Routing: ${params.title}`.slice(0, 140);

  return {
    id: params.id,
    issueId: params.issueId,
    title,
    message: `${params.location} routed to ${params.assignedDepartment} (Score ${params.priorityScore}/100).`.slice(
      0,
      400
    ),
    severity: params.priority === 'Critical' ? 'critical' : 'warning',
    department: params.assignedDepartment,
    read: false,
  };
}

/**
 * Builds consistent action label and human-readable audit notes for issue
 * workflow transitions across both Firestore persistence and optimistic state.
 */
export function buildIssueUpdateAuditSummary(params: {
  previousStatus: IssueStatus;
  nextStatus: IssueStatus;
  previousDepartment: DepartmentName;
  nextDepartment: DepartmentName;
  resolutionNotes: string;
  duplicateReviewStatus?: CampusIssue['duplicateReviewStatus'];
  linkedDuplicateId?: string;
}): { action: string; note: string } {
  const changes: string[] = [];
  if (params.previousStatus !== params.nextStatus) {
    changes.push(`Status: ${params.previousStatus} → ${params.nextStatus}`);
  }
  if (params.previousDepartment !== params.nextDepartment) {
    changes.push(`Department: ${params.previousDepartment} → ${params.nextDepartment}`);
  }
  if (params.duplicateReviewStatus === 'linked_duplicate' && params.linkedDuplicateId) {
    changes.push(`Linked duplicate of ${params.linkedDuplicateId}`);
  } else if (params.duplicateReviewStatus === 'confirmed_unique') {
    changes.push('Duplicate candidate dismissed (confirmed unique)');
  }
  if (params.resolutionNotes.trim()) {
    changes.push(`Notes: ${params.resolutionNotes.trim()}`);
  }

  const action =
    params.previousStatus !== params.nextStatus
      ? `Transitioned to ${params.nextStatus}`
      : params.previousDepartment !== params.nextDepartment
        ? 'Department Reassigned'
        : 'Operational Update';

  return {
    action,
    note: (changes.join(' · ') || 'Updated issue details').slice(0, FIELD_LIMITS.historyNoteMax),
  };
}

/**
 * Escapes CSV cell values per RFC 4180 and neutralizes leading spreadsheet
 * formula characters (=, +, -, @, tab, CR) so exported reports open safely.
 */
export function formatSafeCsvCell(raw: string | number | undefined): string {
  const str = String(raw ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Serializes campus issues into an RFC 4180 CSV string for administrative export.
 */
export function serializeIssuesToCsv(issues: CampusIssue[]): string {
  const headers = [
    'ID',
    'Title',
    'Location',
    'Category',
    'Priority',
    'Priority Score',
    'Status',
    'Assigned Department',
    'Origin',
    'Analysis Source',
    'Created At',
    'Resolved At',
  ];
  const rows = issues.map((issue) =>
    [
      issue.id,
      issue.title,
      issue.location,
      issue.category,
      issue.priority,
      issue.priorityScore,
      issue.status,
      issue.assignedDepartment,
      issue.dataOrigin,
      issue.analysisSource,
      issue.createdAt,
      issue.resolvedAt ?? '',
    ]
      .map(formatSafeCsvCell)
      .join(',')
  );

  return [headers.map(formatSafeCsvCell).join(','), ...rows].join('\n');
}
