// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '../src/components/ErrorBoundary.tsx';
import { useCampusOperations } from '../src/hooks/useCampusOperations.ts';
import {
  buildIssueNotificationPayload,
  buildIssueUpdateAuditSummary,
  formatSafeCsvCell,
  serializeIssuesToCsv,
} from '../src/utils/issueFormatting.ts';
import type { CampusIssue } from '../src/types/campus.ts';

const firebaseMocks = vi.hoisted(() => ({
  testFirestoreConnection: vi.fn(),
  fetchWorkspaceData: vi.fn(),
  fetchWorkspaceSeedFlag: vi.fn(),
  createIssueRecord: vi.fn(),
  updateIssueWorkflow: vi.fn(),
  markNotificationRead: vi.fn(),
  updateDepartmentSla: vi.fn(),
  clearSampleIssuesFromFirestore: vi.fn(),
  generateSafeId: vi.fn((prefix: string) => `${prefix}_generated_1`),
}));

const apiMocks = vi.hoisted(() => ({
  fetchApiHealth: vi.fn(),
  validateTransitionViaApi: vi.fn(),
}));

const seedMocks = vi.hoisted(() => ({
  seedSampleCampusData: vi.fn(),
  ensureDepartmentsExist: vi.fn(),
}));

vi.mock('../src/services/firebase.ts', () => firebaseMocks);
vi.mock('../src/services/apiClient.ts', () => apiMocks);
vi.mock('../src/services/sampleSeed.ts', () => seedMocks);

const SAMPLE_ISSUE: CampusIssue = {
  id: 'iss_csv_1',
  title: '=cmd|" /C calc"!A0 Dangerous Formula Title',
  description: 'Leaky valve',
  location: '+North Hall',
  category: 'Infrastructure',
  reportedCategory: 'Infrastructure',
  urgency: 'High',
  affectedScope: 'Entire Floor',
  priority: 'High',
  priorityScore: 66,
  priorityRationale: 'Score 66/100',
  status: 'Submitted',
  assignedDepartment: 'Infrastructure',
  recommendedDepartment: 'Infrastructure',
  aiSummary: 'Summary',
  aiRecommendation: 'Fix valve',
  analysisSource: 'fallback',
  duplicateCandidates: [],
  duplicateReviewStatus: 'none',
  resolutionNotes: '',
  dataOrigin: 'user',
  createdAt: '2026-12-07T10:00:00Z',
  updatedAt: '2026-12-07T10:00:00Z',
};

function HookHarness({
  onReady,
}: {
  onReady: (api: ReturnType<typeof useCampusOperations>) => void;
}) {
  const ops = useCampusOperations();
  if (!ops.loading) {
    onReady(ops);
  }
  return (
    <div>
      <span data-testid="loading">{String(ops.loading)}</span>
      <span data-testid="issue-count">{ops.issues.length}</span>
      <span data-testid="error-msg">{ops.error ?? ''}</span>
    </div>
  );
}

describe('Formatting Utilities, ErrorBoundary & useCampusOperations Hook', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('neutralizes CSV spreadsheet formula prefixes and serializes issue rows safely', () => {
    expect(formatSafeCsvCell('=1+1')).toBe('"\'=1+1"');
    expect(formatSafeCsvCell('+SUM(A1:A2)')).toBe('"\'+SUM(A1:A2)"');
    expect(formatSafeCsvCell('-10')).toBe('"\'-10"');
    expect(formatSafeCsvCell('@HYPERLINK')).toBe('"\'@HYPERLINK"');
    expect(formatSafeCsvCell('Normal "quoted" text')).toBe('"Normal ""quoted"" text"');

    const csv = serializeIssuesToCsv([SAMPLE_ISSUE]);
    const lines = csv.split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('"ID","Title","Location"');
    expect(lines[1]).toContain('"\'=cmd|"" /C calc""!A0 Dangerous Formula Title"');
    expect(lines[1]).toContain('"\'+North Hall"');
  });

  it('builds consistent notifications and audit summaries', () => {
    expect(
      buildIssueNotificationPayload({
        id: 'notif_1',
        issueId: 'iss_1',
        title: 'Flickering lamp',
        location: 'Room 101',
        priority: 'Low',
        priorityScore: 20,
        assignedDepartment: 'Electrical Maintenance',
        hasDuplicates: false,
      })
    ).toBeNull();

    const criticalNotif = buildIssueNotificationPayload({
      id: 'notif_2',
      issueId: 'iss_2',
      title: 'Breaker fire',
      location: 'Block A',
      priority: 'Critical',
      priorityScore: 90,
      assignedDepartment: 'Electrical Maintenance',
      hasDuplicates: false,
    });
    expect(criticalNotif?.severity).toBe('critical');
    expect(criticalNotif?.title).toContain('Critical Issue');

    const audit = buildIssueUpdateAuditSummary({
      previousStatus: 'Submitted',
      nextStatus: 'Resolved',
      previousDepartment: 'IT Support',
      nextDepartment: 'Infrastructure',
      resolutionNotes: 'Replaced roof seal',
      duplicateReviewStatus: 'confirmed_unique',
    });
    expect(audit.action).toBe('Transitioned to Resolved');
    expect(audit.note).toContain('Status: Submitted → Resolved');
    expect(audit.note).toContain('Department: IT Support → Infrastructure');
    expect(audit.note).toContain('confirmed unique');
  });

  it('renders ErrorBoundary recovery screen with parsed Firestore error metadata', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    function BrokenComponent(): never {
      throw new Error(
        JSON.stringify({
          error: 'Missing or insufficient permissions',
          operationType: 'write',
          path: 'issues/iss_123',
        })
      );
    }

    render(
      <ErrorBoundary>
        <BrokenComponent />
      </ErrorBoundary>
    );

    expect(screen.getByText('Workspace Recovery Required')).toBeInTheDocument();
    expect(
      screen.getByText(/Missing or insufficient permissions \(write on issues\/iss_123\)/i)
    ).toBeInTheDocument();
    consoleSpy.mockRestore();
  });

  it('loads initial workspace data, submits new issues optimistically, and transitions workflow', async () => {
    firebaseMocks.testFirestoreConnection.mockResolvedValue({
      connected: true,
      message: 'Firestore connected',
    });
    apiMocks.fetchApiHealth.mockResolvedValue({
      status: 'ok',
      service: 'campusmind-api',
      aiProvider: 'gemini-4-hydrogen',
      geminiConfigured: false,
      timestamp: '2026-12-07T10:00:00Z',
    });
    firebaseMocks.fetchWorkspaceSeedFlag.mockResolvedValue(true);
    firebaseMocks.fetchWorkspaceData.mockResolvedValue({
      issues: [SAMPLE_ISSUE],
      departments: [
        {
          id: 'dept_infra',
          name: 'Infrastructure',
          leadTitle: 'Facilities Civil Engineer',
          slaHours: 24,
          coverageAreas: ['HVAC'],
          updatedAt: '2026-12-07T00:00:00Z',
        },
      ],
      history: [],
      notifications: [
        {
          id: 'notif_existing',
          issueId: SAMPLE_ISSUE.id,
          title: 'Alert',
          message: 'High priority',
          severity: 'warning',
          department: 'Infrastructure',
          read: false,
          createdAt: '2026-12-07T10:00:00Z',
        },
      ],
    });
    firebaseMocks.createIssueRecord.mockResolvedValue(undefined);
    apiMocks.validateTransitionViaApi.mockResolvedValue({ valid: true });
    firebaseMocks.updateIssueWorkflow.mockResolvedValue(undefined);
    firebaseMocks.markNotificationRead.mockResolvedValue(undefined);

    let latestOps: ReturnType<typeof useCampusOperations> | null = null;
    render(
      <HookHarness
        onReady={(ops) => {
          latestOps = ops;
        }}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('false');
    });
    expect(screen.getByTestId('issue-count')).toHaveTextContent('1');

    await act(async () => {
      await latestOps!.submitIssue({
        title: 'Broken laboratory fume hood latch',
        description: 'Latch fails to engage on hood #2 in Science Lab 104.',
        location: 'Science & Research Lab',
        reportedCategory: 'Laboratory',
        urgency: 'High',
        affectedScope: 'Classroom / Lab',
        analysis: {
          detectedCategory: 'Laboratory',
          categoryChanged: false,
          conciseSummary: 'Hood #2 latch broken in Room 104.',
          recommendedDepartment: 'Laboratory Management',
          departmentReason: 'Lab safety gear',
          priority: 'High',
          priorityScore: 62,
          priorityRationale: 'Score 62/100 (High)',
          priorityBreakdown: [],
          actionRecommendation: 'Tag hood out of service.',
          safetyNotice: null,
          duplicateCandidates: [],
          analysisSource: 'fallback',
        },
      });
    });

    await waitFor(() => {
      expect(screen.getByTestId('issue-count')).toHaveTextContent('2');
    });
    expect(firebaseMocks.createIssueRecord).toHaveBeenCalledTimes(1);

    await act(async () => {
      await latestOps!.updateIssue({
        issue: SAMPLE_ISSUE,
        nextStatus: 'Resolved',
        nextDepartment: 'Infrastructure',
        resolutionNotes: 'Valve tightened and pressure verified.',
      });
      await latestOps!.dismissNotification('notif_existing');
    });

    expect(firebaseMocks.updateIssueWorkflow).toHaveBeenCalledWith(
      expect.objectContaining({
        issueId: SAMPLE_ISSUE.id,
        nextStatus: 'Resolved',
      })
    );
    expect(firebaseMocks.markNotificationRead).toHaveBeenCalledWith('notif_existing');
  });
});
