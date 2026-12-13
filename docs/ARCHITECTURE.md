# Architecture Overview

## Layered Structure

- `src/lib/storage/types.ts`: Zod schemas and TypeScript contracts for job roles, weighted rubric criteria, candidate evaluations, evidence quotes, interviewer availability, scheduled interviews, audit events, outbox messages, and workspace policy.
- `src/lib/domain/`: Pure TypeScript business logic covered by Vitest unit tests:
  - `quote-verifier.ts`: Normalizes Unicode, Romanian comma/cedilla diacritics, and whitespace to verify every LLM-cited `evidenceQuote` as an exact substring of the extracted CV text, returning exact character offsets for UI highlighting and downgrading ungrounded quotes.
  - `rubric.ts`: Computes weighted Must-Have and Nice-to-Have scores (`0` to `100`), enforces the `MISSING_MUST_HAVE` knock-out flag, caps scores on `minYears` shortfalls, truncates partial quotes cleanly at word boundaries (`truncateAtWord`), evaluates policy `passScoreThreshold` (`meetsPassThreshold`), recalculates existing candidates on rubric updates (`recalculateCandidateForRole`), and sorts leaderboards by Must-Have pass status then score.
  - `handoff.ts`: Builds unidirectional `HR Autopilot` onboarding handoff JSON payloads (`buildHrAutopilotHandoffPayload`) and plain-text intake briefs (`formatHrAutopilotOnboardingBrief`) while respecting Blind Screening masking.
  - `blind.ts`: Deterministic Blind Screening masking for candidate names, emails, phones, profile slugs, birth/age cues, honorifics, and addresses inside both headers and CV preview excerpts.
  - `scheduler.ts`: Republic of Moldova 2025 to 2027 holiday-aware business calendar (`Europe/Chisinau`), conflict-free 45-min / 60-min interviewer slot finder, bottleneck diagnostics, and RFC-5545 `.ics` generator with `CRLF` endings and 75-octet line folding.
- `src/lib/ai/`: Multi-provider LLM adapter (`client.ts`), deterministic EN/RO/RU CV scorer (`fallback.ts` with employment year-range parsing), sliding-window and daily rate limiter (`rate-limit.ts`), and request configuration reader (`request-config.ts`).
- `src/lib/storage/`: `HiringDataStore` abstraction with `PostgresStore` (`postgres-adapter.ts` using promise-chained save serialization, `supabase-server.ts`) and `LocalDemoStore` (`local-store.ts` with per-role CV deduplication) backed by session-scoped `localStorage` (`hirescore_state_v1:<workspaceId>`), plus React Context provider (`store.tsx`).
- `src/lib/i18n/`: English product dictionary (`en.ts`, `index.ts`) and humanizer helpers (`labels.ts`) preventing raw enum or snake_case leakage.
- `src/lib/utils/`: File download helpers (`download.ts` including RFC-4180 CSV escaping) and DNS-resolving SSRF/IP helpers (`security.ts`).

## Persistence Strategy

API routes under `src/app/api/` run as stateless Next.js Route Handlers. Each browser session generates a scoped `workspaceId` stored in `localStorage` (`hirescore_workspace_id_v1`) so concurrent visitors do not overwrite one another. Workspace mutations persist to Supabase Postgres via `/api/workspace` when `SUPABASE_URL`, `SUPABASE_API_KEY`, and `HIRESCORE_SERVER_DB_SECRET` are configured, falling back to browser `localStorage` when unconfigured.
