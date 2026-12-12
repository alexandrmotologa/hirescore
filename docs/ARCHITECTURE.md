# Architecture Overview

## Layered Structure

- `src/lib/storage/types.ts`: Zod schemas and TypeScript contracts for job roles, weighted rubric criteria, candidate evaluations, evidence quotes, interviewer availability, scheduled interviews, audit events, outbox messages, and workspace policy.
- `src/lib/domain/`: Pure TypeScript business logic covered by Vitest unit tests:
  - `quote-verifier.ts`: Normalizes Unicode, Romanian comma/cedilla diacritics, and whitespace to verify every LLM-cited `evidenceQuote` as an exact substring of the extracted CV text, returning exact character offsets for UI highlighting and downgrading ungrounded quotes.
  - `rubric.ts`: Computes weighted Must-Have and Nice-to-Have scores (`0` to `100`), enforces the `MISSING_MUST_HAVE` knock-out flag, caps scores on `minYears` shortfalls, and sorts leaderboards by Must-Have pass status then score.
  - `blind.ts`: Deterministic Blind Screening masking for candidate names, emails, phones, profile slugs, birth/age cues, honorifics, and addresses inside both headers and CV preview excerpts.
  - `scheduler.ts`: Republic of Moldova 2025 to 2027 holiday-aware business calendar (`Europe/Chisinau`), conflict-free 45-min / 60-min interviewer slot finder, bottleneck diagnostics, and RFC-5545 `.ics` generator with `CRLF` endings and 75-octet line folding.
  - `qa-assistant.ts`: Pre-LLM scope guard and deterministic bilingual Q&A responder grounded in current workspace state.
- `src/lib/ai/`: Multi-provider LLM adapter (`client.ts`), deterministic EN/RO/RU CV scorer (`fallback.ts`), sliding-window and daily rate limiter (`rate-limit.ts`), and request configuration reader (`request-config.ts`).
- `src/lib/storage/`: `HiringDataStore` abstraction with `PostgresStore` (`postgres-adapter.ts`, `supabase-server.ts`) and `LocalDemoStore` (`local-store.ts`) backed by `localStorage` (`hirescore_state_v1`), plus React Context provider (`store.tsx`).
- `src/lib/i18n/`: Complete English (`en.ts`) and Romanian (`ro.ts`) dictionaries enforced by a shared `Dictionary` type, plus humanizer helpers (`labels.ts`) preventing raw enum or snake_case leakage.
- `src/lib/utils/`: File download helpers (`download.ts` including RFC-4180 CSV escaping) and SSRF/IP helpers (`security.ts`).

## Persistence Strategy

API routes under `src/app/api/` run as stateless Next.js Route Handlers. Workspace mutations persist to Supabase Postgres via `/api/workspace` when `SUPABASE_URL`, `SUPABASE_API_KEY`, and `HIRESCORE_SERVER_DB_SECRET` are configured, falling back to browser `localStorage` in local or unconfigured demo sessions. `Reset Demo` restores the realistic baseline roles, interviewers, and sample CVs.
