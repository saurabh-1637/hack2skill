# Security Summary

**Reviewed Files**: 28
**Issues Resolved**: 5

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server/services/geminiService.ts` | `GEMINI_API_KEY` is read exclusively from server `process.env` and never bundled or sent to browser code. |
| Request & Attachment Validation | `server/validators/issueSchemas.ts` | Strict Zod schemas enforce min/max lengths, enum allowlists, and restrict attachments to JPEG/PNG/WebP under 2 MB (blocking SVG/script uploads). |
| Rate Limiting, Headers & Caching | `server/middleware/errorHandler.ts`, `server/app.ts` | Configures `helmet` headers, `express-rate-limit` (90 req/min general API, 25 req/min AI endpoints), and `Cache-Control: no-store` on `/api/*` responses. |
| Safe Rendering | `src/pages/*`, `src/components/*` | All user-submitted text renders strictly via React text bindings with zero `dangerouslySetInnerHTML` or raw HTML injection. |
| Database Schema & Audit Trail | `firestore.rules`, `firebase-blueprint.json`, `src/services/firebase.ts` | Enforces exact key allowlists (`hasAll`/`hasOnly`), field length limits, `request.time` integrity on user creates/updates, bounded historical `createdAt` strictly for `dataOrigin == 'sample'`, closed-state locking, `deleteField()` cleanup when unlinking duplicates or reopening tickets, and immutable `issueHistory` records. |
| Transition & Triage Integrity | `server/controllers/aiController.ts`, `server/services/decisionEngine.ts`, `tsconfig.json` | Prevents saving edits on `Closed` tickets unless reopening to `Under Review`, requires resolution notes before resolving, applies word-boundary keyword checks, and compiles under strict TypeScript (`"strict": true`). |

### Open Demonstration Posture & Dependency Note
- Because authentication was intentionally excluded per project requirements, Firestore rules validate data shape, sizes, enums, and immutability without per-user auth gates; production deployment must add Firebase Authentication and role checks before broad public hosting.
- `bun audit` previously reported a transitive advisory in `@grpc/grpc-js@1.9.16` inside `firebase > @firebase/firestore` (server-side gRPC transport is unused in browser WebChannel Firestore clients).
