import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  clearSampleIssuesFromFirestore,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { buildSampleIssues, SAMPLE_DEPARTMENTS } from './sampleFixtures';

/**
 * Seeds labeled demonstration campus operations records into Firestore after
 * removing prior sample records to avoid audit-history or closed-ticket conflicts.
 */
export async function seedSampleCampusData(): Promise<number> {
  // Remove previous sample docs first so restoring never collides with immutable history or closed-ticket update rules
  await clearSampleIssuesFromFirestore();

  const existingDeptsSnap = await getDocs(query(collection(db, 'departments'), limit(10)));
  const existingDeptIds = new Set(existingDeptsSnap.docs.map((d) => d.id));
  const sampleIssues = buildSampleIssues(Date.now());

  const batch = writeBatch(db);

  for (const dept of SAMPLE_DEPARTMENTS) {
    if (!existingDeptIds.has(dept.id)) {
      batch.set(doc(db, 'departments', dept.id), {
        ...dept,
        coverageAreas: [...dept.coverageAreas],
        updatedAt: serverTimestamp(),
      });
    }
  }

  for (const issue of sampleIssues) {
    batch.set(doc(db, 'issues', issue.id), {
      ...issue,
      createdAt: issue.createdAt,
      updatedAt: serverTimestamp(),
      ...(issue.resolvedAt ? { resolvedAt: issue.resolvedAt } : {}),
    });

    const histId = `hist_${issue.id}`;
    batch.set(doc(db, 'issueHistory', histId), {
      id: histId,
      issueId: issue.id,
      action: 'Sample Record Initialized',
      toStatus: issue.status,
      department: issue.assignedDepartment,
      note: 'Demonstration campus operations record loaded for workspace evaluation.',
      actorLabel: 'Workspace Seeder',
      createdAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'notifications', 'notif_sample_01'), {
    id: 'notif_sample_01',
    issueId: 'sample_iss_01',
    title: 'Critical Issue: Main electrical breaker tripping',
    message: 'Engineering Block A Floor 2 routed to Electrical Maintenance (Score 87/100).',
    severity: 'critical',
    department: 'Electrical Maintenance',
    read: false,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'notifications', 'notif_sample_02'), {
    id: 'notif_sample_02',
    issueId: 'sample_iss_08',
    title: 'Potential Duplicate Flagged: Central Library Wi-Fi',
    message: '72% match with active issue sample_iss_02. Admin confirmation required.',
    severity: 'warning',
    department: 'IT Support',
    read: false,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'system', 'workspace'), {
    seeded: true,
    sampleCount: sampleIssues.length,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return sampleIssues.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'issues');
  }
}

export async function ensureDepartmentsExist(): Promise<void> {
  const existingDeptsSnap = await getDocs(query(collection(db, 'departments'), limit(10)));
  const existingDeptIds = new Set(existingDeptsSnap.docs.map((d) => d.id));
  const missing = SAMPLE_DEPARTMENTS.filter((dept) => !existingDeptIds.has(dept.id));
  if (missing.length === 0) return;

  const batch = writeBatch(db);
  for (const dept of missing) {
    batch.set(doc(collection(db, 'departments'), dept.id), {
      ...dept,
      coverageAreas: [...dept.coverageAreas],
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'departments');
  }
}
