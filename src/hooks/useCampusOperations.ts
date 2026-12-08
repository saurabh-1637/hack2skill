import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchApiHealth,
  type HealthStatus,
  validateTransitionViaApi,
} from '../services/apiClient';
import {
  clearSampleIssuesFromFirestore,
  createIssueRecord,
  fetchWorkspaceData,
  fetchWorkspaceSeedFlag,
  generateSafeId,
  markNotificationRead,
  testFirestoreConnection,
  updateDepartmentSla,
  updateIssueWorkflow,
} from '../services/firebase';
import { ensureDepartmentsExist, seedSampleCampusData } from '../services/sampleSeed';
import type {
  AffectedScope,
  CampusIssue,
  DepartmentConfig,
  DepartmentName,
  IssueAnalysisResponse,
  IssueCategory,
  IssueHistoryEntry,
  IssueStatus,
  OperationalNotification,
  UrgencyLevel,
} from '../types/campus';

export function useCampusOperations() {
  const [issues, setIssues] = useState<CampusIssue[]>([]);
  const [departments, setDepartments] = useState<DepartmentConfig[]>([]);
  const [history, setHistory] = useState<IssueHistoryEntry[]>([]);
  const [notifications, setNotifications] = useState<OperationalNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [firestoreOnline, setFirestoreOnline] = useState<boolean | null>(null);

  const initAttemptedRef = useRef(false);

  const loadData = useCallback(async (isInitial = false) => {
    if (isInitial) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }
    setError(null);

    try {
      const [connStatus, apiHealth] = await Promise.all([
        testFirestoreConnection(),
        fetchApiHealth().catch(() => null),
      ]);

      setFirestoreOnline(connStatus.connected);
      if (apiHealth) {
        setHealth(apiHealth);
      }

      if (!connStatus.connected) {
        throw new Error(connStatus.message);
      }

      let workspace = await fetchWorkspaceData();

      if (isInitial && workspace.issues.length === 0) {
        const alreadySeeded = await fetchWorkspaceSeedFlag();
        if (!alreadySeeded) {
          await seedSampleCampusData();
          workspace = await fetchWorkspaceData();
        } else if (workspace.departments.length === 0) {
          await ensureDepartmentsExist();
          workspace = await fetchWorkspaceData();
        }
      } else if (workspace.departments.length === 0) {
        await ensureDepartmentsExist();
        workspace = await fetchWorkspaceData();
      }

      setIssues(workspace.issues);
      setDepartments(workspace.departments);
      setHistory(workspace.history);
      setNotifications(workspace.notifications);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load campus workspace data.';
      setError(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (initAttemptedRef.current) return;
    initAttemptedRef.current = true;
    void loadData(true);
  }, [loadData]);

  const submitIssue = useCallback(
    async (params: {
      title: string;
      description: string;
      location: string;
      reportedCategory: IssueCategory;
      urgency: UrgencyLevel;
      affectedScope: AffectedScope;
      analysis: IssueAnalysisResponse;
      attachmentName?: string;
      attachmentMimeType?: string;
    }): Promise<CampusIssue> => {
      const issueId = generateSafeId('iss');
      const hasDuplicates = params.analysis.duplicateCandidates.length > 0;

      const newIssueCore: Omit<CampusIssue, 'createdAt' | 'updatedAt' | 'resolvedAt'> = {
        id: issueId,
        title: params.title.trim(),
        description: params.description.trim(),
        location: params.location.trim(),
        category: params.analysis.detectedCategory,
        reportedCategory: params.reportedCategory,
        urgency: params.urgency,
        affectedScope: params.affectedScope,
        priority: params.analysis.priority,
        priorityScore: params.analysis.priorityScore,
        priorityRationale: params.analysis.priorityRationale,
        status: 'Submitted',
        assignedDepartment: params.analysis.recommendedDepartment,
        recommendedDepartment: params.analysis.recommendedDepartment,
        aiSummary: params.analysis.conciseSummary,
        aiRecommendation: params.analysis.actionRecommendation,
        analysisSource: params.analysis.analysisSource,
        duplicateCandidates: params.analysis.duplicateCandidates,
        duplicateReviewStatus: hasDuplicates ? 'pending_review' : 'none',
        resolutionNotes: '',
        attachmentName: params.attachmentName,
        attachmentMimeType: params.attachmentMimeType,
        dataOrigin: 'user',
      };

      await createIssueRecord({
        issue: newIssueCore,
        historyNote: `Triage (${params.analysis.analysisSource === 'gemini' ? 'Gemini AI' : 'Rule Engine'}): Priority ${params.analysis.priority} (${params.analysis.priorityScore}/100) · Routed to ${params.analysis.recommendedDepartment}`,
      });

      const nowIso = new Date().toISOString();
      const createdIssue: CampusIssue = {
        ...newIssueCore,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const newHistoryEntry: IssueHistoryEntry = {
        id: generateSafeId('hist'),
        issueId,
        action: 'Issue Submitted',
        toStatus: createdIssue.status,
        department: createdIssue.assignedDepartment,
        note: `Triage (${params.analysis.analysisSource === 'gemini' ? 'Gemini AI' : 'Rule Engine'}): Priority ${params.analysis.priority} (${params.analysis.priorityScore}/100) · Routed to ${params.analysis.recommendedDepartment}`,
        actorLabel: 'Campus Intake Portal',
        createdAt: nowIso,
      };

      setIssues((prev) => [createdIssue, ...prev]);
      setHistory((prev) => [newHistoryEntry, ...prev]);
      if (
        createdIssue.priority === 'Critical' ||
        createdIssue.priority === 'High' ||
        createdIssue.duplicateCandidates.length > 0
      ) {
        const newNotif: OperationalNotification = {
          id: generateSafeId('notif'),
          issueId,
          title:
            createdIssue.priority === 'Critical'
              ? `Critical Issue: ${createdIssue.title}`.slice(0, 140)
              : createdIssue.duplicateCandidates.length > 0
                ? `Potential Duplicate Flagged: ${createdIssue.title}`.slice(0, 140)
                : `High Priority Routing: ${createdIssue.title}`.slice(0, 140),
          message: `${createdIssue.location} routed to ${createdIssue.assignedDepartment} (Score ${createdIssue.priorityScore}/100).`.slice(
            0,
            400
          ),
          severity:
            createdIssue.priority === 'Critical'
              ? 'critical'
              : 'warning',
          department: createdIssue.assignedDepartment,
          read: false,
          createdAt: nowIso,
        };
        setNotifications((prev) => [newNotif, ...prev]);
      }

      return createdIssue;
    },
    []
  );

  const updateIssue = useCallback(
    async (params: {
      issue: CampusIssue;
      nextStatus: IssueStatus;
      nextDepartment: DepartmentName;
      resolutionNotes: string;
      duplicateReviewStatus?: CampusIssue['duplicateReviewStatus'];
      linkedDuplicateId?: string;
      actorLabel?: string;
    }): Promise<void> => {
      const validation = await validateTransitionViaApi({
        currentStatus: params.issue.status,
        nextStatus: params.nextStatus,
        assignedDepartment: params.nextDepartment,
        resolutionNotes: params.resolutionNotes,
      });

      if (!validation.valid) {
        throw new Error(validation.error || 'Status transition validation failed.');
      }

      await updateIssueWorkflow({
        issueId: params.issue.id,
        previousStatus: params.issue.status,
        nextStatus: params.nextStatus,
        previousDepartment: params.issue.assignedDepartment,
        nextDepartment: params.nextDepartment,
        resolutionNotes: params.resolutionNotes,
        duplicateReviewStatus: params.duplicateReviewStatus,
        linkedDuplicateId: params.linkedDuplicateId,
        actorLabel: params.actorLabel,
      });

      const nowIso = new Date().toISOString();
      const resolvedMark =
        params.nextStatus === 'Resolved' || params.nextStatus === 'Closed';
      const changes: string[] = [];
      if (params.issue.status !== params.nextStatus) {
        changes.push(`Status: ${params.issue.status} → ${params.nextStatus}`);
      }
      if (params.issue.assignedDepartment !== params.nextDepartment) {
        changes.push(`Department: ${params.issue.assignedDepartment} → ${params.nextDepartment}`);
      }
      if (params.duplicateReviewStatus === 'linked_duplicate' && params.linkedDuplicateId) {
        changes.push(`Linked duplicate of ${params.linkedDuplicateId}`);
      } else if (params.duplicateReviewStatus === 'confirmed_unique') {
        changes.push('Duplicate candidate dismissed (confirmed unique)');
      }
      if (params.resolutionNotes.trim()) {
        changes.push(`Notes: ${params.resolutionNotes.trim()}`);
      }

      setIssues((prev) =>
        prev.map((item) => {
          if (item.id !== params.issue.id) return item;
          const nextReview = params.duplicateReviewStatus ?? item.duplicateReviewStatus;
          return {
            ...item,
            status: params.nextStatus,
            assignedDepartment: params.nextDepartment,
            resolutionNotes: params.resolutionNotes,
            duplicateReviewStatus: nextReview,
            linkedDuplicateId:
              nextReview === 'linked_duplicate'
                ? params.linkedDuplicateId ?? item.linkedDuplicateId
                : undefined,
            updatedAt: nowIso,
            resolvedAt: resolvedMark ? nowIso : undefined,
          };
        })
      );

      setHistory((prev) => [
        {
          id: generateSafeId('hist'),
          issueId: params.issue.id,
          action:
            params.issue.status !== params.nextStatus
              ? `Transitioned to ${params.nextStatus}`
              : params.issue.assignedDepartment !== params.nextDepartment
                ? 'Department Reassigned'
                : 'Operational Update',
          fromStatus: params.issue.status,
          toStatus: params.nextStatus,
          department: params.nextDepartment,
          note: changes.join(' · ') || 'Updated issue details',
          actorLabel: params.actorLabel ?? 'Operations Admin',
          createdAt: nowIso,
        },
        ...prev,
      ]);
    },
    []
  );

  const dismissNotification = useCallback(async (notificationId: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, read: true } : n))
    );
    await markNotificationRead(notificationId);
  }, []);

  const saveDepartmentSettings = useCallback(
    async (departmentId: string, slaHours: number, leadTitle: string) => {
      await updateDepartmentSla(departmentId, slaHours, leadTitle);
      const nowIso = new Date().toISOString();
      setDepartments((prev) =>
        prev.map((d) =>
          d.id === departmentId
            ? { ...d, slaHours, leadTitle: leadTitle.slice(0, 100), updatedAt: nowIso }
            : d
        )
      );
    },
    []
  );

  const loadSampleDataset = useCallback(async () => {
    await seedSampleCampusData();
    await loadData(false);
  }, [loadData]);

  const clearSampleDataset = useCallback(async () => {
    await clearSampleIssuesFromFirestore();
    await loadData(false);
  }, [loadData]);

  return {
    issues,
    departments,
    history,
    notifications,
    loading,
    refreshing,
    error,
    health,
    firestoreOnline,
    refreshWorkspace: () => loadData(false),
    submitIssue,
    updateIssue,
    dismissNotification,
    saveDepartmentSettings,
    loadSampleDataset,
    clearSampleDataset,
  };
}
