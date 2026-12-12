# hirescore

Evidence-cited candidate screening, weighted rubric scoring, blind review mode, and conflict-free interview scheduling.

`hirescore` is built with Next.js App Router, TypeScript, Tailwind CSS, Zod, `unpdf`, `mammoth`, and Supabase Postgres. It ingests a Job Description and multiple PDF, DOCX, TXT, or MD CVs (up to 4 MB and 20,000 characters), anchors every criterion verdict to an exact substring quote verified against the extracted CV text, generates gap-targeted technical interview questions, finds conflict-free interviewer slots, and exports RFC-5545 `.ics` calendar invites alongside printable A4 scorecards upon human shortlist sign-off.

## Ecosystem Positioning (0% Overlap)

`hirescore` sits strictly upstream of onboarding in the local HR automation ecosystem:

- `hirescore`: Covers pre-hire work from Job Description rubric setup and multi-CV batch screening through blind review, technical interview question generation, conflict-free slot finding, `.ics` scheduling, and A4 interview scorecards.
- `hr-autopilot`: Starts after a hiring decision is made. Covers single-hire onboarding, salary band verification, hardware kit assignment, offer letters, Moldova leave overlap tracking, and employee offboarding liquidation.
- `convosim`: Runs multi-turn adversarial evaluations for conversational AI agents.
- `parsebench`: Benchmarks low-level PDF table and OCR extraction pipelines.
- `evalarena`: Runs pairwise blind model preference tournaments and Bradley-Terry ELO ratings.

## Core Workflows

1. **Recruitment Command Center (`/`)**
   Displays live KPI metrics (Active Roles, Candidates Screened, Shortlist Ready, Interviews Scheduled) with direct navigation, an Autopilot vs. Human Responsibility matrix separating automated scoring from mandatory human shortlist/rejection gates, an audit trail, and an Outbox supporting SSRF-guarded Webhook POST delivery.

2. **Multi-CV Intake and Evidence Workbench (`/screening`)**
   Starts with a clean intake state offering sample CV presets or real multi-file upload (PDF, DOCX, TXT, MD up to 4 MB and 20,000 characters). Ranks candidates by Must-Have compliance first and weighted Nice-to-Have score second. Every criterion links to a verified verbatim quote highlighted directly inside the CV text. Quotes that fail normalized substring verification are downgraded to unverified claims and flagged for interviewer verification. Includes a one-click Blind Screening toggle that masks candidate names, emails, phone numbers, profile links, age markers, and location cues until shortlist approval.

3. **Scorecard and Slot Scheduler (`/interviews`)**
   Scans interviewer busy intervals across Monday to Friday business hours (`09:00` to `17:30` `Europe/Chisinau`), excluding weekends and Republic of Moldova public holidays, to return top 3 conflict-free 45-minute or 60-minute interview windows. Exports RFC-5545 `.ics` calendar invitations and editable A4 printable Structured Interview Scorecards (`.txt`, `.md`, or Print A4).

4. **Job Rubrics, Bias Guard and CSV Export (`/roles`)**
   Manages active job rubrics, Must-Have vs. Nice-to-Have criterion weights (`1` to `10`), optional minimum years thresholds, workspace policy thresholds, and RFC-4180 CSV export of candidate evaluations.

## Dual AI Execution and Guardrails

- **Live LLM Mode:** Executes against server-configured credentials (Google Gemini, OpenAI, or Anthropic) with Zod schema validation and per-IP burst plus daily rate limits (`src/lib/ai/rate-limit.ts`).
- **Deterministic Fallback Mode:** When no API key is configured or rate limits are reached, a built-in English, Romanian, and Russian NLP scorer matches criteria, extracts verbatim CV evidence sentences, detects year gaps, and synthesizes gap-targeted interview questions locally.
- **Anti-Hallucination Quote Verification:** All AI-returned `evidenceQuote` strings are normalized (Unicode NFKC, Romanian `ş/ș` and `ţ/ț` alignment, whitespace collapse) and verified as real substrings of the extracted CV text (`src/lib/domain/quote-verifier.ts`).
- **Hiring Q&A Scope Guard:** Requests to `/api/ai/qa` are capped at 500 characters and checked pre-LLM (`evaluateHiringQuestionScope`) to block off-topic coding trivia, post-hire payroll/leave questions, and prompt-injection payloads.

## Persistence and Bilingual UI (EN / RO)

- **Supabase Postgres + Local Fallback:** Shared workspace state persists in isolated `hirescore_*` Postgres tables (`src/lib/storage/supabase-server.ts`, schema in `docs/supabase_schema.sql`), with automatic fallback to browser `localStorage` and a `Reset Demo` action when Supabase is not configured.
- **Instant `[ EN | RO ]` Switch:** Translates navigation, rubric labels, error states, interview questions, scorecards, feedback email templates, `.ics` descriptions, and audit entries between English and Romanian while preserving verbatim CV evidence quotes in their original language.

## Local Development

```bash
npm install
cp .env.example .env.local
npm run dev
```

Run automated checks and production build:

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

## Documentation

- [Architecture and Data Model](docs/ARCHITECTURE.md)
- [API Reference](docs/API.md)
- [Supabase Schema](docs/supabase_schema.sql)
- [Execution Master Plan](MASTER_PLAN.md)

## License

MIT. See [LICENSE](LICENSE).
