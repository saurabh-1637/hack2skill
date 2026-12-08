# CampusMind — Intelligent Campus Operations Platform

> **Transforming Campus Problems into Intelligent Decisions.**

Built for **Hack2Skill — Build Smarter Ecosystems** (Campus Environment Vertical).

---

## 1. Problem Statement & Real-World Problem
Campus operations across universities and large educational institutions are fragmented. Students, lab staff, and faculty report infrastructure, electrical, network, laboratory, and sanitation problems across disconnected emails, chat threads, and paper logs. Consequently, administrators struggle to:
- Prioritize urgent safety and campus-wide outages objectively.
- Detect duplicate reports submitted by multiple students for the same building or floor.
- Route tickets reliably to the right operational department.
- Track resolution timelines and identify recurring infrastructure hotspots.

## 2. Target Users
- **Students & Faculty**: Submit structured infrastructure, lab, IT, safety, and maintenance reports with optional supporting photos.
- **Campus Operations Administrators**: Review AI-assisted triage recommendations, confirm potential duplicates, monitor SLA metrics, and query operational trends.
- **Department Maintenance Teams**: Manage assigned queues across *IT Support*, *Electrical Maintenance*, *Infrastructure*, *Housekeeping*, *Laboratory Management*, and *Administration*.

## 3. Proposed Solution & Main Features
CampusMind converts unstructured campus incident reports into structured operational intelligence through seven integrated modules:
1. **Overview (Campus Command Center)**: Live KPIs, category distribution, 7-day submission/resolution trends, department SLA performance, building hotspots, and priority queue. Sample demonstration records (`Sample Data`) are visibly distinguished from live `User Submitted` reports.
2. **Report Issue (Smart Intake)**: Validated intake form supporting 8 categories, urgency, operational scope, and optional JPEG/PNG/WebP image inspection (up to 2 MB). Triggers server-side AI or deterministic triage and persists records to Firestore.
3. **Issue Management**: Searchable, multi-facet filtered issue ledger with sorting, full audit trail (`issueHistory`), status transitions (`Submitted`, `Under Review`, `Assigned`, `In Progress`, `Resolved`, `Closed`), department reassignment, and human-in-the-loop duplicate confirmation.
4. **Department Operations**: Dedicated operational views for all 6 campus departments with SLA targets, workload metrics, and quick workflow actions.
5. **Campus Analytics**: Real-data location hotspot rankings, department workload stacks, unresolved trends, and automatic multi-report recurring cluster detection.
6. **AI Intelligence & Administrator Assistant**: Grounded conversational operations analyst querying real workspace records without inventing statistics, plus a Duplicate Review Queue and transparent Priority Formula explainer.
7. **Settings**: Live Firestore & Gemini server status, editable department SLA targets, and one-click sample dataset management.

---

## 4. System Architecture

```
React + Vite SPA (Neo + Glass UI)
  ├── Direct Firestore SDK (firebase/firestore)
  │     ├── /issues/{issueId}
  │     ├── /departments/{departmentId}
  │     ├── /issueHistory/{historyId}
  │     ├── /notifications/{notificationId}
  │     └── /system/workspace
  └── Express API Server (/api/* via server.ts)
        ├── GET  /api/health
        ├── POST /api/ai/analyze-issue       ──▶ Gemini 4 Hydrogen (JSON Schema)
        │                                        └── Deterministic Rule Engine Fallback
        ├── POST /api/issues/validate-transition
        └── POST /api/assistant/query        ──▶ Grounded Gemini Analyst + Fallback
```

---

## 5. Technology Stack
- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS v4, Motion (`motion/react`), Lucide React, Recharts.
- **Backend**: Node.js 22, Express 4, TypeScript (`tsx`), Zod, Helmet, `express-rate-limit`.
- **Database**: Firebase Firestore (Enterprise Edition) with hardened `firestore.rules` and `firebase-blueprint.json`.
- **AI**: Google Gemini API (`@google/genai`, `gemini-4-hydrogen` structured JSON output) with deterministic rule-based fallback.
- **Testing & Linting**: Vitest, Supertest, React Testing Library, `@firebase/eslint-plugin-security-rules`.

---

## 6. Database Design
Defined formally in `firebase-blueprint.json` and enforced in `firestore.rules`:
- `issues`: Operational tickets including `title`, `description`, `location`, `category`, `reportedCategory`, `urgency`, `affectedScope`, `priority`, `priorityScore`, `priorityRationale`, `status`, `assignedDepartment`, `recommendedDepartment`, `aiSummary`, `aiRecommendation`, `analysisSource` (`gemini` | `fallback`), `duplicateCandidates` (max 5), `duplicateReviewStatus`, `resolutionNotes`, `dataOrigin` (`user` | `sample`), `createdAt`, `updatedAt`, `resolvedAt`.
- `departments`: Department SLA targets (`slaHours`), lead titles, and coverage areas.
- `issueHistory`: Immutable audit log of status changes and reassignments (`allow update, delete: if false`).
- `notifications`: Operational alerts for high/critical issues and duplicate flags.
- `system`: Sentinel state tracking one-time demonstration dataset initialization.

---

## 7. Intelligence & Decision-Making Algorithms
1. **Transparent Priority Scoring (0–100)**:
   - **Reporter Urgency (40 pts)**: Low (10), Medium (20), High (32), Critical (40).
   - **Operational Scope (25 pts)**: Individual (6), Classroom/Lab (14), Entire Floor (20), Whole Building/Campus (25).
   - **Category Risk Weight (20 pts)**: Safety (20), Electricity (17), Laboratory (16), Internet & Wi-Fi (14), Infrastructure (13), Classroom Equipment (11), Cleaning (8), Other (7).
   - **Hazard Signal Modifiers (15 pts)**: Up to 3 acute hazard terms (`fire`, `smoke`, `spark`, `chemical`, `gas`, `flood`, `outage`, `shock`, `exposed`, etc.).
   - Thresholds: `>= 75` Critical, `>= 52` High, `>= 30` Medium, `< 30` Low. Safety-tagged reports enforce human supervisor review.
2. **Duplicate Detection**: Combines normalized token Jaccard similarity (50%), character trigram Jaccard similarity (25%), building/location match (17%), and category match (8%). Candidates `>= 0.34` are flagged for **administrator confirmation** and never merged automatically.
3. **Deterministic Fallback**: If `GEMINI_API_KEY` is absent or an upstream Gemini request fails, keyword classification, department routing rules, summarization, and analytics assistant responses run deterministically and label outputs explicitly as `Rule-Based Engine`.

---

## 8. Setup, Testing & Deployment Instructions

### Environment Variables (`.env.example`)
- `GEMINI_API_KEY`: Server-side Gemini API key (never exposed to browser bundles).
- `APP_URL`: Hosted application URL.

### Local Development
```bash
npm install
npm run dev
```
Runs Express + Vite middleware on `http://localhost:3000`.

### Automated Tests & Linting
```bash
npm test           # Runs Vitest unit, Supertest API, rules-alignment, and React component tests
npm run lint       # TypeScript strict type-check (tsc --noEmit)
npm run lint:rules # Validates firestore.rules via @firebase/eslint-plugin-security-rules
```

### Production Build & Start
```bash
npm run build
NODE_ENV=production npm start
```

---

## 9. Security Considerations & Known Limitations
- **Open Demonstration Posture**: Per hackathon guidelines, login/signup screens are intentionally omitted so evaluators land directly on the dashboard. Consequently, Firestore rules enforce strict schema, type, enum, size, immutability, and server-timestamp validation rather than per-user authentication. **Do not enter PII or confidential campus data.**
- **Image Attachment Handling**: Uploads are validated strictly to `image/jpeg`, `image/png`, and `image/webp` under 2 MB. Only metadata is stored in Firestore to respect the 1 MB document size limit and keep queries fast.
- **Future Production Roadmap**: Add Firebase Authentication with institutional SSO, role-based security rules for department leads vs. reporters, Cloud Storage signed URLs for persistent photo evidence, and vector embeddings (`gemini-embedding-2`) for semantic cross-semester duplicate clustering.
