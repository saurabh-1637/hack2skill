# Security Summary

**Reviewed Files**: 31
**Issues Resolved**: 6

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server/services/geminiService.ts` | `GEMINI_API_KEY` is read exclusively from server `process.env` with per-call timeouts (10s) and never bundled or sent to browser code. |
| Request & Attachment Validation | `server/validators/issueSchemas.ts` | Strict Zod schemas enforce min/max lengths, enum allowlists, and restrict attachments to JPEG/PNG/WebP under 2 MB (blocking SVG/script uploads). |
| Rate Limiting, Headers & Caching | `server/middleware/errorHandler.ts`, `server/app.ts` | Configures `helmet` headers, `express-rate-limit` (90 req/min general API, 25 req/min AI endpoints), and `Cache-Control: no-store` on `/api/*` responses. |
| Safe Rendering | `src/pages/*`, `src/components/*` | All user-submitted text renders strictly via React text bindings with zero `dangerouslySetInnerHTML` or raw HTML injection. |
| Database Schema & Audit Trail | `firestore.rules`, `firebase-blueprint.json`, `src/services/firebase.ts`, `src/services/sampleSeed.ts` | Enforces exact key allowlists (`hasAll`/`hasOnly`), field length limits, `request.time` integrity on user creates/updates, clean sample clearing before seed restoration, closed-state locking, `deleteField()` cleanup when unlinking duplicates or reopening tickets, and immutable `issueHistory` records. |
| Client-Rule Synchronicity & Strict TS | `src/pages/SettingsPage.tsx`, `server/controllers/aiController.ts`, `server/services/decisionEngine.ts`, `tsconfig.json` | Validates `leadTitle` bounds before Firestore writes, prevents saving edits on `Closed` tickets unless reopening to `Under Review`, requires resolution notes before resolving, and compiles cleanly under `"strict": true`. |

### Open Demonstration Posture & Dependency Note
- Per demonstration specifications, login/signup screens are omitted so judges access the operations command center directly; therefore Firestore rules validate structure, bounds, and state invariants rather than per-user authentication, and no PII should be stored without adding Firebase Authentication first.
- `bun audit` reports 2 transitive advisories in `@grpc/grpc-js@1.9.16` under `firebase > @firebase/firestore` (server gRPC transport is unused in browser WebChannel Firestore clients).
