import { describe, expect, it } from 'vitest';
import type { CampusIssue, DepartmentConfig } from '../src/types/campus.ts';
import {
  computeCampusMetrics,
  computeCategoryBreakdown,
  computeDailyTrends,
  computeDepartmentStats,
  computeIssueSlaStatus,
  computeLocationHotspots,
} from '../src/utils/analytics.ts';

const NOW = new Date('2026-12-07T20:00:00Z').getTime();

const SAMPLE_DEPTS: DepartmentConfig[] = [
  {
    id: 'dept_electrical',
    name: 'Electrical Maintenance',
    leadTitle: 'Chief Electrician',
    slaHours: 4,
    coverageAreas: ['Power'],
    updatedAt: '2026-12-07T00:00:00Z',
  },
  {
    id: 'dept_it_support',
    name: 'IT Support',
    leadTitle: 'Network Lead',
    slaHours: 8,
    coverageAreas: ['Wi-Fi'],
    updatedAt: '2026-12-07T00:00:00Z',
  },
];

const SAMPLE_LIST: CampusIssue[] = [
  {
    id: 'iss_1',
    title: 'Overdue breaker fault',
    description: 'Power drop in lab.',
    location: 'Engineering Block A',
    category: 'Electricity',
    reportedCategory: 'Electricity',
    urgency: 'Critical',
    affectedScope: 'Entire Floor',
    priority: 'Critical',
    priorityScore: 87,
    priorityRationale: 'Score 87/100',
    status: 'In Progress',
    assignedDepartment: 'Electrical Maintenance',
    recommendedDepartment: 'Electrical Maintenance',
    aiSummary: 'Breaker trip.',
    aiRecommendation: 'Inspect panel.',
    analysisSource: 'fallback',
    duplicateCandidates: [],
    duplicateReviewStatus: 'none',
    resolutionNotes: '',
    dataOrigin: 'user',
    createdAt: '2026-12-07T10:00:00Z', // 10h old -> Over 4h SLA
    updatedAt: '2026-12-07T11:00:00Z',
  },
  {
    id: 'iss_2',
    title: 'Library Wi-Fi drops',
    description: 'Intermittent Wi-Fi.',
    location: 'Central Library',
    category: 'Internet and Wi-Fi',
    reportedCategory: 'Internet and Wi-Fi',
    urgency: 'High',
    affectedScope: 'Entire Floor',
    priority: 'High',
    priorityScore: 66,
    priorityRationale: 'Score 66/100',
    status: 'Resolved',
    assignedDepartment: 'IT Support',
    recommendedDepartment: 'IT Support',
    aiSummary: 'Wi-Fi drop.',
    aiRecommendation: 'Reset AP.',
    analysisSource: 'gemini',
    duplicateCandidates: [
      { issueId: 'iss_0', title: 'Old Wi-Fi', similarity: 0.7 },
    ],
    duplicateReviewStatus: 'pending_review',
    resolutionNotes: 'Fixed.',
    dataOrigin: 'sample',
    createdAt: '2026-12-06T10:00:00Z',
    updatedAt: '2026-12-06T16:00:00Z',
    resolvedAt: '2026-12-06T16:00:00Z', // 6h resolution
  },
];

describe('Campus Analytics & SLA Calculations', () => {
  it('computes accurate SLA breach and remaining hours without marking resolved tickets overdue', () => {
    const overdue = computeIssueSlaStatus(SAMPLE_LIST[0], 4, NOW);
    expect(overdue.isOpen).toBe(true);
    expect(overdue.ageHours).toBe(10);
    expect(overdue.breached).toBe(true);
    expect(overdue.hoursRemaining).toBe(-6);

    const within = computeIssueSlaStatus(SAMPLE_LIST[0], 24, NOW);
    expect(within.breached).toBe(false);
    expect(within.hoursRemaining).toBe(14);

    const resolved = computeIssueSlaStatus(SAMPLE_LIST[1], 4, NOW);
    expect(resolved.isOpen).toBe(false);
    expect(resolved.breached).toBe(false);
    expect(resolved.ageHours).toBe(6);
  });

  it('aggregates metrics, categories, departments, locations, and 7-day trends accurately', () => {
    const metrics = computeCampusMetrics(SAMPLE_LIST);
    expect(metrics.totalReports).toBe(2);
    expect(metrics.userReports).toBe(1);
    expect(metrics.sampleReports).toBe(1);
    expect(metrics.inProgressIssues).toBe(1);
    expect(metrics.resolvedIssues).toBe(1);
    expect(metrics.criticalIssues).toBe(1);
    expect(metrics.duplicateFlags).toBe(1);
    expect(metrics.avgResolutionHours).toBe(6);

    const cats = computeCategoryBreakdown(SAMPLE_LIST);
    expect(cats).toHaveLength(2);

    const depts = computeDepartmentStats(SAMPLE_LIST, SAMPLE_DEPTS);
    const elec = depts.find((d) => d.department === 'Electrical Maintenance');
    expect(elec?.openTotal).toBe(1);
    expect(elec?.slaBreaches).toBe(1);

    const hotspots = computeLocationHotspots(SAMPLE_LIST);
    expect(hotspots).toHaveLength(2);

    const trends = computeDailyTrends(SAMPLE_LIST);
    expect(trends).toHaveLength(7);
  });
});
