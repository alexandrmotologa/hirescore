<p align="center">
  <img src="docs/images/logo.png?raw=true" alt="hirescore Logo" width="130" style="border-radius: 24px;" />
</p>

<h1 align="center">hirescore</h1>

<p align="center">
  Evidence-cited candidate screening, weighted rubric scoring, blind review mode, and conflict-free interview scheduling.
</p>

<p align="center">
  <a href="https://hirescore-one.vercel.app"><strong>Live Production App</strong></a> ·
  <a href="docs/ARCHITECTURE.md">Architecture</a> ·
  <a href="docs/API.md">API Reference</a> ·
  <a href="MASTER_PLAN.md">Master Plan</a>
</p>

---

`hirescore` is built with Next.js App Router, TypeScript, Tailwind CSS, Zod, `unpdf`, `mammoth`, and Supabase Postgres. It ingests a Job Description and multiple PDF, DOCX, TXT, or MD CVs (up to 4 MB and 20,000 characters across English, Romanian, and Russian), anchors every criterion verdict to an exact substring quote verified against the extracted CV text, generates gap-targeted technical interview questions, finds conflict-free interviewer slots, and exports RFC-5545 `.ics` calendar invites alongside printable A4 scorecards upon human shortlist sign-off.

## Live Demo

<p align="center">
  <img src="docs/images/hirescore_demo.gif?raw=true" alt="hirescore end-to-end screening, blind review, and interview scheduling demo" width="100%" />
</p>

## Interface Walkthrough

| Workflow | View |
| :--- | :--- |
| **Command Center (`/`)**<br/>Pipeline KPIs, Automation vs. Human Gate table, Audit Trail, and Integration Outbox. | <img src="docs/images/dashboard-desktop.png?raw=true" alt="Recruitment Command Center dashboard" width="560" /> |
| **Multi-CV Screening (`/screening`)**<br/>Weighted rubric breakdown linked to verbatim substring quotes highlighted directly in CV text, pass-threshold badges, and gap-targeted questions. | <img src="docs/images/screening-desktop.png?raw=true" alt="Evidence-cited CV screening workbench" width="560" /> |
| **Blind Screening Mode (`/screening`)**<br/>Masks candidate names, emails, phones, profile slugs, age cues, and locations while preserving verbatim evidence alignment until shortlist approval. | <img src="docs/images/screening-blind-desktop.png?raw=true" alt="Blind Screening anti-bias mode" width="560" /> |
| **Slot Scheduler & A4 Scorecard (`/interviews`)**<br/>Scans interviewer busy blocks (`09:00-17:30` `Europe/Chisinau`, excluding Moldova public holidays) and generates `.ics` calendar invites plus printable A4 scorecards. | <img src="docs/images/interviews-desktop.png?raw=true" alt="Conflict-free slot scheduler and A4 scorecard" width="560" /> |
| **Job Rubrics & CSV Export (`/roles`)**<br/>Configures Must-Have knock-outs, weighted Nice-to-Have criteria, auto-rescoring on save, and RFC-4180 CSV exports. | <img src="docs/images/roles-desktop.png?raw=true" alt="Job rubric editor and CSV export" width="560" /> |
| **Responsive Mobile Layout (`375px`)**<br/>Reflows all workflows across `320px` to `1920px` with non-wrapping controls and zero horizontal overflow. | <img src="docs/images/mobile-screening.png?raw=true" alt="Mobile responsive screening workbench" width="260" /> |

## Ecosystem Positioning (0% Overlap)

`hirescore` sits strictly upstream of onboarding in the local `B:\workgit` workspace ecosystem:

- `hirescore`: Covers pre-hire work from Job Description rubric setup and multi-CV batch screening through blind review, technical interview question generation, conflict-free slot finding, `.ics` scheduling, and A4 interview scorecards.
- `hr-autopilot`: Starts after a hiring decision is made. Covers single-hire onboarding, salary band verification, hardware kit assignment, offer letters, Moldova leave overlap tracking, and employee offboarding liquidation.
- `convosim`: Runs multi-turn adversarial evaluations for conversational AI agents.
- `parsebench`: Benchmarks low-level PDF table and OCR extraction pipelines.
- `evalarena`: Runs pairwise blind model preference tournaments and Bradley-Terry ELO ratings.

## Core Workflows

1. **Recruitment Command Center (`/`)**
   Displays live KPI metrics (Active Roles, Candidates Screened, Shortlist Ready, Interviews Scheduled, Recruiter Minutes Saved) with direct navigation, an Automation vs. Human Gate matrix separating automated scoring from mandatory human shortlist/rejection gates, an audit trail, and an Outbox supporting DNS-verified anti-SSRF Webhook POST delivery.

2. **Multi-CV Intake and Evidence Workbench (`/screening`)**
   Starts with a clean intake state offering sample CV presets or real multi-file upload (PDF, DOCX, TXT, MD up to 4 MB and 20,000 characters), with duplicate CV replacement per role. Ranks candidates by Must-Have compliance first and weighted Nice-to-Have score second, marking policy `passScoreThreshold` status visually. Every criterion links to a verified verbatim quote highlighted and auto-scrolled directly inside the CV text. Quotes that fail normalized substring verification are downgraded to unverified claims and flagged for interviewer verification.

3. **Scorecard, Slot Scheduler, and HR Autopilot Handoff (`/interviews`)**
   Scans interviewer busy intervals across Monday to Friday business hours (`09:00` to `17:30` `Europe/Chisinau`), excluding weekends and Republic of Moldova public holidays, to return top 3 conflict-free 45-minute or 60-minute interview windows. Exports RFC-5545 `.ics` calendar invitations and editable A4 printable Structured Interview Scorecards (`.txt`, `.md`, or Print A4) while respecting Blind Screening masking. Includes a unidirectional `Handoff to HR Autopilot` export (`Export Handoff (.JSON)` and `Copy Onboarding Brief`) for shortlisted or scheduled candidates so approved hires can enter onboarding without modifying `hr-autopilot`.

4. **Job Rubrics, Bias Guard and CSV Export (`/roles`)**
   Manages active job rubrics, Must-Have vs. Nice-to-Have criterion weights (`1` to `10`), optional minimum years thresholds, automatic rescoring of role candidates when weights or criteria change, workspace policy thresholds, and RFC-4180 CSV export of candidate evaluations.

## Dual AI Execution and Guardrails

- **Live LLM Mode:** Executes against server-configured credentials (Google Gemini, OpenAI, or Anthropic) with Zod schema validation and per-IP burst plus daily rate limits (`src/lib/ai/rate-limit.ts`).
- **Deterministic Fallback Mode:** When no API key is configured or rate limits are reached, a built-in English, Romanian, and Russian NLP scorer matches criteria, parses real employment date ranges, extracts verbatim CV evidence sentences, detects year gaps, and synthesizes gap-targeted interview questions locally.
- **Anti-Hallucination Quote Verification:** All AI-returned `evidenceQuote` strings are normalized (Unicode NFKC, Romanian `ş/ș` and `ţ/ț` alignment, whitespace collapse) and verified as real substrings of the extracted CV text (`src/lib/domain/quote-verifier.ts`).

## Persistence and Session Isolation

- **Supabase Postgres + Per-Session Isolation:** Each browser session receives an isolated `workspaceId` persisted in isolated `hirescore_*` Postgres tables (`src/lib/storage/supabase-server.ts`, schema in `docs/supabase_schema.sql`) via promise-serialized client saves and atomic upsert-then-prune synchronization, with automatic fallback to browser `localStorage` when Supabase is unconfigured.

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
