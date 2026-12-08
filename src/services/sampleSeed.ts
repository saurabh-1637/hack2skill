import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  clearSampleIssuesFromFirestore,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';

const SAMPLE_DEPARTMENTS = [
  {
    id: 'dept_it_support',
    name: 'IT Support',
    leadTitle: 'Campus Network & AV Lead',
    slaHours: 8,
    coverageAreas: ['Wi-Fi Access Points', 'Lecture Hall AV', 'Campus LAN'],
  },
  {
    id: 'dept_electrical',
    name: 'Electrical Maintenance',
    leadTitle: 'Chief Campus Electrician',
    slaHours: 4,
    coverageAreas: ['Power Panels', 'Emergency Lighting', 'Outlets & UPS'],
  },
  {
    id: 'dept_infrastructure',
    name: 'Infrastructure',
    leadTitle: 'Facilities Civil Engineer',
    slaHours: 24,
    coverageAreas: ['HVAC & Plumbing', 'Roofing & Windows', 'Accessibility Ramps'],
  },
  {
    id: 'dept_housekeeping',
    name: 'Housekeeping',
    leadTitle: 'Sanitation Operations Supervisor',
    slaHours: 12,
    coverageAreas: ['Restrooms', 'Common Areas', 'Waste Management'],
  },
  {
    id: 'dept_laboratory',
    name: 'Laboratory Management',
    leadTitle: 'Lab Safety & Equipment Officer',
    slaHours: 6,
    coverageAreas: ['Fume Hoods', 'Gas Lines', 'Analytical Instruments'],
  },
  {
    id: 'dept_administration',
    name: 'Administration',
    leadTitle: 'Campus Duty Operations Officer',
    slaHours: 16,
    coverageAreas: ['Safety & Egress', 'Building Access', 'Cross-Department Escalation'],
  },
] as const;

function buildSampleIssues(baseNowMs: number) {
  const hoursAgo = (h: number) => Timestamp.fromMillis(baseNowMs - h * 3600 * 1000);
  return [
  {
    id: 'sample_iss_01',
    title: 'Main electrical breaker tripping repeatedly in Engineering Block A',
    description:
      'Power drops across the second-floor CAD lab and adjacent corridor whenever workshop machinery runs. Emergency lights stayed on briefly before flickering.',
    location: 'Engineering Block A',
    category: 'Electricity',
    reportedCategory: 'Electricity',
    urgency: 'Critical',
    affectedScope: 'Entire Floor',
    priority: 'Critical',
    priorityScore: 87,
    priorityRationale: 'Score 87/100 (Critical): Urgency 40/40 + Scope 20/25 + Category 17/20 + Signals 10/15.',
    status: 'In Progress',
    assignedDepartment: 'Electrical Maintenance',
    recommendedDepartment: 'Electrical Maintenance',
    aiSummary: 'Engineering Block A (Entire Floor): Repeated breaker trips interrupting second-floor CAD lab and corridor power.',
    aiRecommendation: 'Immediate dispatch required. Isolate overloaded feeder panel on Floor 2, inspect breaker thermal load, and verify emergency lighting battery backup.',
    analysisSource: 'fallback',
    duplicateCandidates: [],
    duplicateReviewStatus: 'none',
    resolutionNotes: 'Electrician crew inspecting sub-panel B2 load balance.',
    dataOrigin: 'sample',
    createdAt: hoursAgo(26),
    updatedAt: hoursAgo(4),
  },
  {
    id: 'sample_iss_02',
    title: 'Eduroam Wi-Fi packet loss and disconnects in Central Library 3rd floor',
    description:
      'Students in the quiet study wing lose Wi-Fi connectivity every 10 to 15 minutes. Signal strength shows full bars but DNS and portal requests time out.',
    location: 'Central Library',
    category: 'Internet and Wi-Fi',
    reportedCategory: 'Internet and Wi-Fi',
    urgency: 'High',
    affectedScope: 'Entire Floor',
    priority: 'High',
    priorityScore: 66,
    priorityRationale: 'Score 66/100 (High): Urgency 32/40 + Scope 20/25 + Category 14/20 + Signals 0/15.',
    status: 'Assigned',
    assignedDepartment: 'IT Support',
    recommendedDepartment: 'IT Support',
    aiSummary: 'Central Library (Entire Floor): Recurring Wi-Fi drops and DNS timeouts across third-floor quiet study zone.',
    aiRecommendation: 'Same-shift response advised. Check AP-LIB-304 and AP-LIB-306 uplink switch errors and DHCP lease pool saturation.',
    analysisSource: 'fallback',
    duplicateCandidates: [],
    duplicateReviewStatus: 'none',
    resolutionNotes: 'Assigned to Network Team for AP firmware and switch port diagnostics.',
    dataOrigin: 'sample',
    createdAt: hoursAgo(19),
    updatedAt: hoursAgo(6),
  },
  {
    id: 'sample_iss_03',
    title: 'Fume hood airflow alarm sounding in Science & Research Lab 204',
    description:
      'Chemical prep hood #3 triggered low-velocity audible alarm during afternoon organic lab setup. Sash was closed and students paused bench work.',
    location: 'Science & Research Lab',
    category: 'Laboratory',
    reportedCategory: 'Laboratory',
    urgency: 'Critical',
    affectedScope: 'Classroom / Lab',
    priority: 'Critical',
    priorityScore: 80,
    priorityRationale: 'Score 80/100 (Critical): Urgency 40/40 + Scope 14/25 + Category 16/20 + Signals 10/15.',
    status: 'Under Review',
    assignedDepartment: 'Laboratory Management',
    recommendedDepartment: 'Laboratory Management',
    aiSummary: 'Science & Research Lab (Classroom / Lab): Fume hood #3 low-airflow alarm triggered in Room 204; bench work paused.',
    aiRecommendation: 'Immediate dispatch required. Verify rooftop exhaust fan belt, damper actuator, and differential pressure sensor before resuming chemical work.',
    analysisSource: 'fallback',
    duplicateCandidates: [],
    duplicateReviewStatus: 'none',
    resolutionNotes: 'Lab coordinator notified; hood tagged out of service pending HVAC pressure test.',
    dataOrigin: 'sample',
    createdAt: hoursAgo(12),
    updatedAt: hoursAgo(2),
  },
  {
    id: 'sample_iss_04',
    title: 'Chilled water pipe leak above Main Lecture Complex Hall 102 ceiling',
    description:
      'Water is dripping steadily near the east aisle ceiling tiles onto two rows of seats. Maintenance bucket placed temporarily.',
    location: 'Main Lecture Complex',
    category: 'Infrastructure',
    reportedCategory: 'Infrastructure',
    urgency: 'High',
    affectedScope: 'Classroom / Lab',
    priority: 'High',
    priorityScore: 64,
    priorityRationale: 'Score 64/100 (High): Urgency 32/40 + Scope 14/25 + Category 13/20 + Signals 5/15.',
    status: 'Assigned',
    assignedDepartment: 'Infrastructure',
    recommendedDepartment: 'Infrastructure',
    aiSummary: 'Main Lecture Complex (Classroom / Lab): Ceiling chilled-water leak impacting east aisle seating in Hall 102.',
    aiRecommendation: 'Same-shift response advised. Shut isolation valve for Hall 102 HVAC branch, replace damaged acoustic tiles, and dry floor area.',
    analysisSource: 'fallback',
    duplicateCandidates: [],
    duplicateReviewStatus: 'none',
    resolutionNotes: 'Plumbing technician scheduled between 14:00 and 16:00 lecture break.',
    dataOrigin: 'sample',
    createdAt: hoursAgo(38),
    updatedAt: hoursAgo(14),
  },
  {
    id: 'sample_iss_05',
    title: 'Projector HDMI matrix switcher unresponsive in Student Innovation Hub 1B',
    description:
      'Podium display shows no signal when connecting laptops via USB-C or HDMI. Morning design review had to relocate.',
    location: 'Student Innovation Hub',
    category: 'Classroom equipment',
    reportedCategory: 'Classroom equipment',
    urgency: 'Medium',
    affectedScope: 'Classroom / Lab',
    priority: 'Medium',
    priorityScore: 45,
    priorityRationale: 'Score 45/100 (Medium): Urgency 20/40 + Scope 14/25 + Category 11/20 + Signals 0/15.',
    status: 'Resolved',
    assignedDepartment: 'IT Support',
    recommendedDepartment: 'IT Support',
    aiSummary: 'Student Innovation Hub (Classroom / Lab): Podium AV matrix switcher failing to detect laptop video inputs.',
    aiRecommendation: 'Reset Extron podium switcher power rail and test backup HDMI wall plate.',
    analysisSource: 'fallback',
    duplicateCandidates: [],
    duplicateReviewStatus: 'none',
    resolutionNotes: 'Replaced faulty HDMI coupler and updated podium switcher firmware; verified with 2 test laptops.',
    dataOrigin: 'sample',
    createdAt: hoursAgo(52),
    updatedAt: hoursAgo(22),
    resolvedAt: hoursAgo(22),
  },
  {
    id: 'sample_iss_06',
    title: 'West stairwell emergency exit door latch sticking at North Residence Hall',
    description:
      'Push bar requires excessive force to release from inside. Exit sign is illuminated but mechanical latch binds against frame.',
    location: 'North Residence Hall',
    category: 'Safety',
    reportedCategory: 'Safety',
    urgency: 'High',
    affectedScope: 'Whole Building / Campus',
    priority: 'Critical',
    priorityScore: 77,
    priorityRationale: 'Score 77/100 (Critical): Urgency 32/40 + Scope 25/25 + Category 20/20 + Signals 0/15.',
    status: 'Resolved',
    assignedDepartment: 'Administration',
    recommendedDepartment: 'Administration',
    aiSummary: 'North Residence Hall (Whole Building / Campus): West stairwell emergency exit push bar sticking against frame.',
    aiRecommendation: 'Immediate dispatch required. Coordinate locksmith and campus safety officer to realign panic bar strike plate.',
    analysisSource: 'fallback',
    duplicateCandidates: [],
    duplicateReviewStatus: 'none',
    resolutionNotes: 'Strike plate shimmed and lubricated; verified smooth egress release on 10 consecutive tests.',
    dataOrigin: 'sample',
    createdAt: hoursAgo(68),
    updatedAt: hoursAgo(40),
    resolvedAt: hoursAgo(40),
  },
  {
    id: 'sample_iss_07',
    title: 'Restroom sanitation and soap dispenser refill needed in Campus Commons',
    description:
      'Ground-floor men and women restrooms near the dining atrium have empty soap dispensers and wet floor near sinks after lunch rush.',
    location: 'Campus Commons & Dining',
    category: 'Cleaning',
    reportedCategory: 'Cleaning',
    urgency: 'Medium',
    affectedScope: 'Entire Floor',
    priority: 'Medium',
    priorityScore: 48,
    priorityRationale: 'Score 48/100 (Medium): Urgency 20/40 + Scope 20/25 + Category 8/20 + Signals 0/15.',
    status: 'Closed',
    assignedDepartment: 'Housekeeping',
    recommendedDepartment: 'Housekeeping',
    aiSummary: 'Campus Commons & Dining (Entire Floor): Post-lunch restroom cleaning and soap dispenser restocking needed.',
    aiRecommendation: 'Dispatch housekeeping float attendant to sanitize floor and replenish dispensers.',
    analysisSource: 'fallback',
    duplicateCandidates: [],
    duplicateReviewStatus: 'none',
    resolutionNotes: 'Restrooms sanitized, floors dried, and all soap/towel dispensers replenished.',
    dataOrigin: 'sample',
    createdAt: hoursAgo(82),
    updatedAt: hoursAgo(74),
    resolvedAt: hoursAgo(75),
  },
  {
    id: 'sample_iss_08',
    title: 'Central Library 3rd floor Wi-Fi keeps disconnecting during group study',
    description:
      'Laptops and tablets on the 3rd floor library mezzanine drop Eduroam every few minutes and fail to load course pages.',
    location: 'Central Library',
    category: 'Internet and Wi-Fi',
    reportedCategory: 'Internet and Wi-Fi',
    urgency: 'High',
    affectedScope: 'Entire Floor',
    priority: 'High',
    priorityScore: 66,
    priorityRationale: 'Score 66/100 (High): Urgency 32/40 + Scope 20/25 + Category 14/20 + Signals 0/15.',
    status: 'Submitted',
    assignedDepartment: 'IT Support',
    recommendedDepartment: 'IT Support',
    aiSummary: 'Central Library (Entire Floor): Recurring Wi-Fi disconnections affecting 3rd floor study mezzanine.',
    aiRecommendation: 'Same-shift response advised. Review candidate duplicate sample_iss_02 before dispatching a second technician.',
    analysisSource: 'fallback',
    duplicateCandidates: [
      {
        issueId: 'sample_iss_02',
        title: 'Eduroam Wi-Fi packet loss and disconnects in Central Library 3rd floor',
        location: 'Central Library',
        status: 'Assigned',
        similarity: 0.72,
      },
    ],
    duplicateReviewStatus: 'pending_review',
    resolutionNotes: '',
    dataOrigin: 'sample',
    createdAt: hoursAgo(3),
    updatedAt: hoursAgo(3),
  },
  ];
}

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
