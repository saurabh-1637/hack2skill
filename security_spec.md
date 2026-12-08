# CampusMind Security Specification & Firestore Rule Invariants

## Demonstration Environment Access Model
Per project specification, CampusMind intentionally excludes user login/signup screens so judges and campus operators land directly on the operational command center. Therefore, Firestore rules operate in an **open demonstration posture** with strict schema, type, enum, size, immutability, and server-timestamp enforcement rather than per-user authentication gates. No personal information (emails, phone numbers, student IDs) is stored in Firestore.

## Data Invariants
1. **Strict Schema & No Shadow Fields**: Every write to `/issues`, `/departments`, `/issueHistory`, `/notifications`, and `/system` must match exact allowlisted keys (`hasAll` + `hasOnly` on create; `affectedKeys().hasOnly(...)` on update).
2. **Path Variable Hardening**: All single-document operations validate `isValidId(docId)` (`^[a-zA-Z0-9_-]{3,64}$`).
3. **Boundary Limits**: Every string field enforces `.size()` upper and lower bounds matching `firebase-blueprint.json` to prevent oversized payload injection.
4. **Immutable Audit Trail**: `/issueHistory/{historyId}` documents cannot be updated or deleted once created (`allow update, delete: if false;`), and `issueId` must reference an existing issue document.
5. **Immutable Origin & Creation Timestamps**: On `/issues/{issueId}`, `id`, `dataOrigin`, and `createdAt` cannot be modified after creation (`incoming().createdAt == existing().createdAt`).
6. **Temporal Integrity**: `createdAt` on create and `updatedAt` on update must equal `request.time` (enforced via `serverTimestamp()`).
7. **Status Transition Guard**: Once an issue reaches `Closed`, non-reopen arbitrary field mutations are restricted and status values must belong to the 6 valid operational states.

## Adversarial Payloads ("Dirty Dozen")
1. **Shadow Field Injection**: Creating an issue with an extra `isVerifiedAdmin: true` property -> rejected by `hasOnly(...)`.
2. **Oversized ID Poisoning**: Creating `/issues/` with a 500-character document ID -> rejected by `isValidId(issueId)`.
3. **Oversized Description Exhaustion**: Submitting a 10,000-character description -> rejected by `data.description.size() <= 2500`.
4. **Invalid Category Enum**: Submitting `category: "Hacking"` -> rejected by category allowlist.
5. **Invalid Department Enum**: Assigning `assignedDepartment: "ExternalVendor"` -> rejected by department allowlist.
6. **Forged Creation Timestamp**: Updating an issue to rewrite `createdAt` -> rejected by `incoming().createdAt == existing().createdAt`.
7. **Unbounded Duplicate Array**: Injecting 50 duplicate candidates in `duplicateCandidates` -> rejected by `data.duplicateCandidates.size() <= 5`.
8. **Type Confusion on Priority Score**: Setting `priorityScore: "high"` instead of number -> rejected by `data.priorityScore is number`.
9. **Out-of-Range Priority Score**: Setting `priorityScore: 9999` -> rejected by `data.priorityScore >= 0 && data.priorityScore <= 100`.
10. **Audit Log Tampering**: Updating or deleting `/issueHistory/{historyId}` -> rejected by `allow update, delete: if false;`.
11. **Orphan History Entry**: Creating `/issueHistory/{historyId}` referencing a nonexistent `issueId` -> rejected by `exists(/databases/$(database)/documents/issues/$(incoming().issueId))`.
12. **Client-Spoofed Timestamp**: Creating an issue with a backdated `createdAt` timestamp instead of `request.time` -> rejected by `incoming().createdAt == request.time`.
