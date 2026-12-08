import {
  CATEGORIES,
  DEPARTMENTS,
  type CampusIssue,
  type DepartmentConfig,
} from '../types/campus';

export interface IssueSlaStatus {
  isOpen: boolean;
  ageHours: number;
  slaHours: number;
  breached: boolean;
  hoursRemaining: number;
}

export function computeIssueSlaStatus(
  issue: CampusIssue,
  slaHours: number,
  referenceNowMs = Date.now()
): IssueSlaStatus {
  const safeSla = Math.max(1, Number(slaHours) || 12);
  const createdMs = new Date(issue.createdAt).getTime();
  const isOpen = issue.status !== 'Resolved' && issue.status !== 'Closed';
  const endMs =
    !isOpen && issue.resolvedAt
      ? new Date(issue.resolvedAt).getTime()
      : referenceNowMs;
  const ageHours = Number.isFinite(createdMs)
    ? Math.max(0, Number(((endMs - createdMs) / (1000 * 60 * 60)).toFixed(1)))
    : 0;
  const hoursRemaining = Number((safeSla - ageHours).toFixed(1));
  return {
    isOpen,
    ageHours,
    slaHours: safeSla,
    breached: isOpen && ageHours > safeSla,
    hoursRemaining,
  };
}

export interface CampusMetricsSummary {
  totalReports: number;
  userReports: number;
  sampleReports: number;
  pendingIssues: number;
  inProgressIssues: number;
  resolvedIssues: number;
  criticalIssues: number;
  duplicateFlags: number;
  avgResolutionHours: number | null;
}

export function computeCampusMetrics(issues: CampusIssue[]): CampusMetricsSummary {
  const totalReports = issues.length;
  const userReports = issues.filter((i) => i.dataOrigin === 'user').length;
  const sampleReports = issues.filter((i) => i.dataOrigin === 'sample').length;

  const pendingIssues = issues.filter(
    (i) => i.status === 'Submitted' || i.status === 'Under Review' || i.status === 'Assigned'
  ).length;
  const inProgressIssues = issues.filter((i) => i.status === 'In Progress').length;
  const resolvedIssues = issues.filter(
    (i) => i.status === 'Resolved' || i.status === 'Closed'
  ).length;
  const criticalIssues = issues.filter(
    (i) =>
      i.priority === 'Critical' &&
      i.status !== 'Resolved' &&
      i.status !== 'Closed'
  ).length;
  const duplicateFlags = issues.filter(
    (i) => i.duplicateReviewStatus === 'pending_review' && i.duplicateCandidates.length > 0
  ).length;

  const resolvedWithDuration = issues
    .filter((i) => (i.status === 'Resolved' || i.status === 'Closed') && i.resolvedAt)
    .map((i) => {
      const start = new Date(i.createdAt).getTime();
      const end = new Date(i.resolvedAt!).getTime();
      return Math.max(0.1, (end - start) / (1000 * 60 * 60));
    })
    .filter((hrs) => Number.isFinite(hrs));

  const avgResolutionHours =
    resolvedWithDuration.length > 0
      ? Number(
          (
            resolvedWithDuration.reduce((sum, h) => sum + h, 0) /
            resolvedWithDuration.length
          ).toFixed(1)
        )
      : null;

  return {
    totalReports,
    userReports,
    sampleReports,
    pendingIssues,
    inProgressIssues,
    resolvedIssues,
    criticalIssues,
    duplicateFlags,
    avgResolutionHours,
  };
}

export function computeCategoryBreakdown(issues: CampusIssue[]) {
  const map = new Map<string, { category: string; total: number; open: number; resolved: number }>();
  for (const cat of CATEGORIES) {
    map.set(cat, { category: cat, total: 0, open: 0, resolved: 0 });
  }
  for (const issue of issues) {
    const entry = map.get(issue.category) ?? {
      category: issue.category,
      total: 0,
      open: 0,
      resolved: 0,
    };
    entry.total += 1;
    if (issue.status === 'Resolved' || issue.status === 'Closed') {
      entry.resolved += 1;
    } else {
      entry.open += 1;
    }
    map.set(issue.category, entry);
  }
  return [...map.values()].filter((e) => e.total > 0).sort((a, b) => b.total - a.total);
}

export function computeDepartmentStats(
  issues: CampusIssue[],
  departments: DepartmentConfig[]
) {
  const deptMap = new Map(departments.map((d) => [d.name, d]));

  return DEPARTMENTS.map((deptName) => {
    const deptIssues = issues.filter((i) => i.assignedDepartment === deptName);
    const pending = deptIssues.filter(
      (i) => i.status === 'Submitted' || i.status === 'Under Review' || i.status === 'Assigned'
    ).length;
    const inProgress = deptIssues.filter((i) => i.status === 'In Progress').length;
    const resolved = deptIssues.filter(
      (i) => i.status === 'Resolved' || i.status === 'Closed'
    ).length;
    const criticalOpen = deptIssues.filter(
      (i) =>
        i.priority === 'Critical' &&
        i.status !== 'Resolved' &&
        i.status !== 'Closed'
    ).length;
    const total = deptIssues.length;
    const resolutionRate = total > 0 ? Math.round((resolved / total) * 100) : 0;
    const config = deptMap.get(deptName);
    const slaHours = config?.slaHours ?? 12;
    const slaBreaches = deptIssues.filter(
      (i) => computeIssueSlaStatus(i, slaHours).breached
    ).length;

    return {
      department: deptName,
      shortName: deptName
        .replace(' Maintenance', '')
        .replace(' Management', ''),
      total,
      pending,
      inProgress,
      resolved,
      openTotal: pending + inProgress,
      criticalOpen,
      slaBreaches,
      resolutionRate,
      slaHours,
      leadTitle: config?.leadTitle ?? 'Department Duty Lead',
      configId: config?.id ?? '',
    };
  });
}

export function computeLocationHotspots(issues: CampusIssue[]) {
  const map = new Map<
    string,
    { location: string; total: number; open: number; critical: number; topCategory: string; categories: Record<string, number> }
  >();

  for (const issue of issues) {
    const existing = map.get(issue.location) ?? {
      location: issue.location,
      total: 0,
      open: 0,
      critical: 0,
      topCategory: issue.category,
      categories: {},
    };
    existing.total += 1;
    if (issue.status !== 'Resolved' && issue.status !== 'Closed') {
      existing.open += 1;
    }
    if (issue.priority === 'Critical' || issue.priority === 'High') {
      existing.critical += 1;
    }
    existing.categories[issue.category] = (existing.categories[issue.category] ?? 0) + 1;
    const topEntry = Object.entries(existing.categories).sort((a, b) => b[1] - a[1])[0];
    if (topEntry) {
      existing.topCategory = topEntry[0];
    }
    map.set(issue.location, existing);
  }

  return [...map.values()].sort((a, b) => b.total - a.total);
}

function toLocalDayKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function computeDailyTrends(issues: CampusIssue[]) {
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const buckets = new Map<string, { label: string; submitted: number; resolved: number; unresolved: number }>();

  const today = new Date();
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    const key = toLocalDayKey(d);
    buckets.set(key, {
      label: `${dayNames[d.getDay()]} ${d.getDate()}`,
      submitted: 0,
      resolved: 0,
      unresolved: 0,
    });
  }

  for (const issue of issues) {
    const createdDate = new Date(issue.createdAt);
    if (!Number.isFinite(createdDate.getTime())) continue;
    const createdKey = toLocalDayKey(createdDate);
    const bucket = buckets.get(createdKey);
    if (bucket) {
      bucket.submitted += 1;
      if (issue.status === 'Resolved' || issue.status === 'Closed') {
        bucket.resolved += 1;
      } else {
        bucket.unresolved += 1;
      }
    }
  }

  return [...buckets.values()];
}
