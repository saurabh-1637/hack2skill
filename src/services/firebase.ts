import { initializeApp } from 'firebase/app';
import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  writeBatch,
  updateDoc,
  where,
  type DocumentData,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  CampusIssue,
  DepartmentConfig,
  DepartmentName,
  IssueHistoryEntry,
  IssueStatus,
  OperationalNotification,
} from '../types/campus';
import { FIELD_LIMITS } from '../types/campus';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo: Array<{ providerId?: string | null; email?: string | null }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: null,
      email: null,
      emailVerified: null,
      isAnonymous: true,
      tenantId: null,
      providerInfo: [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<{
  connected: boolean;
  message: string;
}> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { connected: true, message: 'Firestore connected' };
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      return {
        connected: false,
        message: 'Firestore client appears offline. Verify Firebase configuration.',
      };
    }
    return {
      connected: true,
      message: 'Firestore reachable',
    };
  }
}

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') {
    return val;
  }
  return new Date().toISOString();
}

function mapIssueDoc(data: DocumentData): CampusIssue {
  return {
    id: String(data.id),
    title: String(data.title),
    description: String(data.description),
    location: String(data.location),
    category: data.category,
    reportedCategory: data.reportedCategory ?? data.category,
    urgency: data.urgency,
    affectedScope: data.affectedScope ?? 'Classroom / Lab',
    priority: data.priority,
    priorityScore: Number(data.priorityScore ?? 0),
    priorityRationale: String(data.priorityRationale ?? ''),
    status: data.status,
    assignedDepartment: data.assignedDepartment,
    recommendedDepartment: data.recommendedDepartment ?? data.assignedDepartment,
    aiSummary: String(data.aiSummary ?? ''),
    aiRecommendation: String(data.aiRecommendation ?? ''),
    analysisSource: data.analysisSource === 'gemini' ? 'gemini' : 'fallback',
    duplicateCandidates: Array.isArray(data.duplicateCandidates)
      ? data.duplicateCandidates
      : [],
    duplicateReviewStatus: data.duplicateReviewStatus ?? 'none',
    linkedDuplicateId: data.linkedDuplicateId ? String(data.linkedDuplicateId) : undefined,
    resolutionNotes: String(data.resolutionNotes ?? ''),
    attachmentName: data.attachmentName ? String(data.attachmentName) : undefined,
    attachmentMimeType: data.attachmentMimeType ? String(data.attachmentMimeType) : undefined,
    dataOrigin: data.dataOrigin === 'sample' ? 'sample' : 'user',
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
    resolvedAt: data.resolvedAt ? timestampToIso(data.resolvedAt) : undefined,
  };
}

function mapDepartmentDoc(data: DocumentData): DepartmentConfig {
  return {
    id: String(data.id),
    name: data.name,
    leadTitle: String(data.leadTitle),
    slaHours: Number(data.slaHours),
    coverageAreas: Array.isArray(data.coverageAreas) ? data.coverageAreas.map(String) : [],
    updatedAt: timestampToIso(data.updatedAt),
  };
}

function mapHistoryDoc(data: DocumentData): IssueHistoryEntry {
  return {
    id: String(data.id),
    issueId: String(data.issueId),
    action: String(data.action),
    fromStatus: data.fromStatus ? String(data.fromStatus) : undefined,
    toStatus: data.toStatus ? String(data.toStatus) : undefined,
    department: data.department ? String(data.department) : undefined,
    note: String(data.note ?? ''),
    actorLabel: String(data.actorLabel ?? 'Campus Operator'),
    createdAt: timestampToIso(data.createdAt),
  };
}

function mapNotificationDoc(data: DocumentData): OperationalNotification {
  return {
    id: String(data.id),
    issueId: String(data.issueId),
    title: String(data.title),
    message: String(data.message),
    severity: data.severity ?? 'info',
    department: String(data.department ?? ''),
    read: Boolean(data.read),
    createdAt: timestampToIso(data.createdAt),
  };
}

export function generateSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12);
  const randomPart =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `${cleanPrefix}_${randomPart}`.slice(0, FIELD_LIMITS.idMax);
}

export async function fetchWorkspaceData(): Promise<{
  issues: CampusIssue[];
  departments: DepartmentConfig[];
  history: IssueHistoryEntry[];
  notifications: OperationalNotification[];
}> {
  try {
    const [issuesSnap, deptsSnap, historySnap, notifSnap] = await Promise.all([
      getDocs(query(collection(db, 'issues'), orderBy('createdAt', 'desc'), limit(100))),
      getDocs(query(collection(db, 'departments'), limit(10))),
      getDocs(query(collection(db, 'issueHistory'), orderBy('createdAt', 'desc'), limit(100))),
      getDocs(query(collection(db, 'notifications'), orderBy('createdAt', 'desc'), limit(30))),
    ]);

    return {
      issues: issuesSnap.docs.map((d) => mapIssueDoc(d.data())),
      departments: deptsSnap.docs.map((d) => mapDepartmentDoc(d.data())),
      history: historySnap.docs.map((d) => mapHistoryDoc(d.data())),
      notifications: notifSnap.docs.map((d) => mapNotificationDoc(d.data())),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'issues');
  }
}

export async function fetchWorkspaceSeedFlag(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'system', 'workspace'));
    return snap.exists() && Boolean(snap.data()?.seeded);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'system/workspace');
  }
}

export async function createIssueRecord(params: {
  issue: Omit<CampusIssue, 'createdAt' | 'updatedAt' | 'resolvedAt'>;
  historyNote: string;
}): Promise<void> {
  const { issue, historyNote } = params;
  const issueRef = doc(db, 'issues', issue.id);
  const historyId = generateSafeId('hist');
  const historyRef = doc(db, 'issueHistory', historyId);

  const batch = writeBatch(db);

  const issuePayload: Record<string, unknown> = {
    id: issue.id,
    title: issue.title.slice(0, FIELD_LIMITS.titleMax),
    description: issue.description.slice(0, FIELD_LIMITS.descriptionMax),
    location: issue.location.slice(0, FIELD_LIMITS.locationMax),
    category: issue.category,
    reportedCategory: issue.reportedCategory,
    urgency: issue.urgency,
    affectedScope: issue.affectedScope,
    priority: issue.priority,
    priorityScore: issue.priorityScore,
    priorityRationale: issue.priorityRationale.slice(0, FIELD_LIMITS.priorityRationaleMax),
    status: issue.status,
    assignedDepartment: issue.assignedDepartment,
    recommendedDepartment: issue.recommendedDepartment,
    aiSummary: issue.aiSummary.slice(0, FIELD_LIMITS.aiSummaryMax),
    aiRecommendation: issue.aiRecommendation.slice(0, FIELD_LIMITS.aiRecommendationMax),
    analysisSource: issue.analysisSource,
    duplicateCandidates: issue.duplicateCandidates.slice(0, FIELD_LIMITS.maxDuplicateCandidates),
    duplicateReviewStatus: issue.duplicateReviewStatus,
    resolutionNotes: issue.resolutionNotes.slice(0, FIELD_LIMITS.resolutionNotesMax),
    dataOrigin: issue.dataOrigin,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (issue.attachmentName) {
    issuePayload.attachmentName = issue.attachmentName.slice(0, 160);
  }
  if (issue.attachmentMimeType) {
    issuePayload.attachmentMimeType = issue.attachmentMimeType.slice(0, 64);
  }

  batch.set(issueRef, issuePayload);

  batch.set(historyRef, {
    id: historyId,
    issueId: issue.id,
    action: 'Issue Submitted',
    toStatus: issue.status,
    department: issue.assignedDepartment,
    note: historyNote.slice(0, FIELD_LIMITS.historyNoteMax),
    actorLabel: 'Campus Intake Portal',
    createdAt: serverTimestamp(),
  });

  if (issue.priority === 'Critical' || issue.priority === 'High' || issue.duplicateCandidates.length > 0) {
    const notifId = generateSafeId('notif');
    const notifRef = doc(db, 'notifications', notifId);
    batch.set(notifRef, {
      id: notifId,
      issueId: issue.id,
      title:
        issue.priority === 'Critical'
          ? `Critical Issue: ${issue.title}`.slice(0, 140)
          : issue.duplicateCandidates.length > 0
            ? `Potential Duplicate Flagged: ${issue.title}`.slice(0, 140)
            : `High Priority Routing: ${issue.title}`.slice(0, 140),
      message: `${issue.location} routed to ${issue.assignedDepartment} (Score ${issue.priorityScore}/100).`.slice(
        0,
        400
      ),
      severity:
        issue.priority === 'Critical'
          ? 'critical'
          : issue.priority === 'High' || issue.duplicateCandidates.length > 0
            ? 'warning'
            : 'info',
      department: issue.assignedDepartment,
      read: false,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `issues/${issue.id}`);
  }
}

export async function updateIssueWorkflow(params: {
  issueId: string;
  previousStatus: IssueStatus;
  nextStatus: IssueStatus;
  previousDepartment: DepartmentName;
  nextDepartment: DepartmentName;
  resolutionNotes: string;
  duplicateReviewStatus?: CampusIssue['duplicateReviewStatus'];
  linkedDuplicateId?: string;
  actorLabel?: string;
}): Promise<void> {
  const issueRef = doc(db, 'issues', params.issueId);
  const historyId = generateSafeId('hist');
  const historyRef = doc(db, 'issueHistory', historyId);

  const batch = writeBatch(db);

  const updates: Record<string, unknown> = {
    status: params.nextStatus,
    assignedDepartment: params.nextDepartment,
    resolutionNotes: params.resolutionNotes.slice(0, FIELD_LIMITS.resolutionNotesMax),
    updatedAt: serverTimestamp(),
  };

  if (params.duplicateReviewStatus) {
    updates.duplicateReviewStatus = params.duplicateReviewStatus;
    if (params.duplicateReviewStatus !== 'linked_duplicate') {
      updates.linkedDuplicateId = deleteField();
    }
  }
  if (params.linkedDuplicateId && params.duplicateReviewStatus === 'linked_duplicate') {
    updates.linkedDuplicateId = params.linkedDuplicateId;
  }
  if (params.nextStatus === 'Resolved' || params.nextStatus === 'Closed') {
    updates.resolvedAt = serverTimestamp();
  } else if (params.previousStatus === 'Resolved' || params.previousStatus === 'Closed') {
    updates.resolvedAt = deleteField();
  }

  batch.update(issueRef, updates);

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

  batch.set(historyRef, {
    id: historyId,
    issueId: params.issueId,
    action:
      params.previousStatus !== params.nextStatus
        ? `Transitioned to ${params.nextStatus}`
        : params.previousDepartment !== params.nextDepartment
          ? 'Department Reassigned'
          : 'Operational Update',
    fromStatus: params.previousStatus,
    toStatus: params.nextStatus,
    department: params.nextDepartment,
    note: (changes.join(' · ') || 'Updated issue details').slice(0, FIELD_LIMITS.historyNoteMax),
    actorLabel: params.actorLabel ?? 'Operations Admin',
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `issues/${params.issueId}`);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), {
      read: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function updateDepartmentSla(
  departmentId: string,
  slaHours: number,
  leadTitle: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'departments', departmentId), {
      slaHours,
      leadTitle: leadTitle.slice(0, 100),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `departments/${departmentId}`);
  }
}

export async function clearSampleIssuesFromFirestore(): Promise<number> {
  try {
    const [sampleSnap, sampleHistSnap, sampleNotifSnap] = await Promise.all([
      getDocs(query(collection(db, 'issues'), where('dataOrigin', '==', 'sample'), limit(50))),
      getDocs(
        query(
          collection(db, 'issueHistory'),
          where('actorLabel', '==', 'Workspace Seeder'),
          limit(50)
        )
      ),
      getDocs(query(collection(db, 'notifications'), limit(50))),
    ]);

    const batch = writeBatch(db);
    let deletedCount = 0;

    for (const d of sampleSnap.docs) {
      batch.delete(d.ref);
      deletedCount += 1;
    }
    for (const h of sampleHistSnap.docs) {
      batch.delete(h.ref);
    }
    for (const n of sampleNotifSnap.docs) {
      if (n.id.startsWith('notif_sample_')) {
        batch.delete(n.ref);
      }
    }

    batch.set(doc(db, 'system', 'workspace'), {
      seeded: true,
      sampleCount: 0,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return deletedCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'issues');
  }
}
