# Security Summary

**Reviewed Files**: 36
**Issues Resolved**: 8

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server/services/geminiService.ts`, `server/services/geminiPrompts.ts` | `GEMINI_API_KEY` is read exclusively from server `process.env` with per-call timeouts (10s) and never bundled or sent to browser code. |
| Request & Attachment Validation | `server/validators/issueSchemas.ts` | Strict Zod schemas enforce min/max lengths, enum allowlists, and restrict attachments to JPEG/PNG/WebP under 2 MB (blocking SVG/script uploads). |
| Rate Limiting, Headers & CSP | `server/middleware/errorHandler.ts`, `server/app.ts` | Configures production Content-Security-Policy (`script-src 'self'`, `object-src 'none'`), `Permissions-Policy`, `x-powered-by` removal, `express-rate-limit` (90 req/min general API, 25 req/min AI endpoints), masked 500 error responses, and `Cache-Control: no-store` on `/api/*`. |
| Safe Rendering & CSV Export | `src/pages/*`, `src/components/*`, `src/utils/issueFormatting.ts` | All user-submitted text renders strictly via React text bindings with zero `dangerouslySetInnerHTML`, and exported CSV cells neutralize leading spreadsheet formula characters (`=`, `+`, `-`, `@`, tab, CR). |
| Database Schema & Audit Trail | `firestore.rules`, `firebase-blueprint.json`, `src/services/firebase.ts`, `src/services/sampleSeed.ts` | Enforces exact key allowlists (`hasAll`/`hasOnly`), field length limits, `request.time` integrity on user creates/updates, clean sample clearing before seed restoration, closed-state locking, `deleteField()` cleanup when unlinking duplicates or reopening tickets, and immutable `issueHistory` records. |
| Client-Rule Synchronicity & Strict TS | `src/pages/SettingsPage.tsx`, `server/controllers/aiController.ts`, `server/services/decisionEngine.ts`, `tsconfig.json` | Validates `leadTitle` bounds before Firestore writes, prevents saving edits on `Closed` tickets unless reopening to `Under Review`, requires resolution notes before resolving, and compiles cleanly under `"strict": true` with `noUnusedLocals`, `noUnusedParameters`, `noImplicitReturns`, and `noFallthroughCasesInSwitch`. |

### Open Demonstration Posture & Dependency Note
- Per demonstration specifications, login/signup screens are omitted so judges access the operations command center directly; therefore Firestore rules validate structure, bounds, and state invariants rather than per-user authentication, and no PII should be stored without adding Firebase Authentication first.
- `npm audit --omit=dev` flags 4 transitive advisories in `@grpc/grpc-js` under `firebase > @firebase/firestore` (server gRPC transport is unused in browser WebChannel Firestore clients).
