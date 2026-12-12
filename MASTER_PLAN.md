# `hirescore`: Architecture, Engineering and Vercel Deployment Master Plan

> Evidence-cited candidate screening, weighted rubric scoring, and interview slot orchestration.
> Target positioning: Applied AI Engineer, HRTech Automation Architect, Full-Stack AI Product Engineer.
> Ecosystem synergy: Upstream pre-hire counterpart to `hr-autopilot` (0% overlap: `hirescore` handles JD-to-Shortlist screening and technical interview scheduling before an offer or onboarding begins).

## 1. Executive Summary and Strategic Positioning

### 1.1 Real-World Business Problem
When a company publishes an opening on local job boards or LinkedIn, HR and engineering leads receive 60 to 150 PDF or DOCX CVs across English, Romanian, and Russian. Manual screening introduces three recurring operational failures:
1. Opaque "black-box" AI scores: generic screening tools output an arbitrary number (`87% match`) with zero verifiable proof, causing hiring managers to distrust the ranking or overlook strong candidates whose skills were phrased differently.
2. Unstructured interviews: engineering leads skim a resume five minutes before a call and ask generic questions instead of probing exact missing requirements or unverified claims from the CV.
3. Calendar ping-pong: coordinating technical interview slots across two or three interviewers creates multi-day scheduling delays where strong candidates accept competing offers.

### 1.2 Ecosystem Audit Across `B:\workgit` (0% Overlap)
An audit of the existing projects in `B:\workgit` confirms zero functional duplication:
- `hr-autopilot`: Starts after hiring approval. Handles single-candidate onboarding, salary band checks, hardware kit assignment, offer letters, Moldova leave overlap analysis, and employee offboarding/liquidation (`monthlySalary / 21.75`).
- `convosim`: Multi-turn adversarial chatbot simulator and finite-state-machine policy evaluator.
- `parsebench`: Low-level PDF table and OCR extraction benchmark arena.
- `evalarena`: Pairwise blind LLM preference tournament and Bradley-Terry ELO benchmarking studio.
- `hirescore` (this project): Pre-hire decision cockpit starting at the Job Description (JD) and multi-CV batch intake. It computes transparent rubric scores anchored in exact verbatim CV quotes, masks personal identifiers in Blind Screening mode, generates gap-targeted technical interview questions, finds conflict-free interviewer slots across Moldova business calendars, and exports RFC-5545 `.ics` invites plus A4 printable scorecards upon human shortlist sign-off. Once a candidate passes interviews, handoff stops cleanly at the hiring boundary before `hr-autopilot` onboarding starts.

### 1.3 Portfolio, GitHub and LinkedIn Positioning
- GitHub metadata coupling (12 topics across 4 dimensions):
  - Primary Domain: `hr-tech`, `candidate-screening`, `recruitment-automation`
  - Protocols / Formats: `ics-calendar`, `pdf-parsing`, `json-schema`
  - Engineering Patterns: `evidence-grounded-ai`, `human-in-the-loop`, `deterministic-fallback`
  - Stack / Category: `nextjs`, `typescript`, `supabase`
- 90-second demo hook: Upload real PDF/DOCX/TXT CVs alongside a Job Description, verify every criterion score against an exact highlighted quote inside the CV, toggle Blind Screening, review gap-targeted interview questions, and schedule a conflict-free technical interview with one manager sign-off click.

## 2. System Architecture

```
+-----------------------------------------------------------------------+
|                    Intake Layer (Job Description + CVs)               |
|   JD Preset / Custom JD  +  Multi-CV Upload (PDF/DOCX/TXT, max 4 MB)  |
+-----------------------------------------------------------------------+
                                   |
                                   v
+-----------------------------------------------------------------------+
|               Dual AI Extraction & Evidence Pipeline                  |
|                                                                       |
|  +-----------------------------+     +-----------------------------+  |
|  | Text Extractor              |---->| Evidence-Cited Scorer       |  |
|  | - unpdf / mammoth (<=20k ch)|     | - Gemini Server Key / BYOK  |  |
|  | - Multi-language EN/RO/RU   |     | - Zod strict schema         |  |
|  +-----------------------------+     | - Deterministic NLP fallback|  |
|                                      +-----------------------------+  |
|                                                    |                  |
|                                                    v                  |
|  +-----------------------------------------------------------------+  |
|  |        Weighted Rubric, Gap Detector & Calendar Engine          |  |
|  |  - Must-Have Gate + Weighted Nice-to-Have Score (0..100)        |  |
|  |  - Exact Verbatim Quote Verification (substring check on CV)    |  |
|  |  - Gap-Targeted Interview Questions + Interviewer Slot Finder   |  |
|  +-----------------------------------------------------------------+  |
+-------------------------------------|---------------------------------+
                                      |
             +------------------------+------------------------+
             v                                                 v
+-------------------------------+         +-----------------------------+
|  Supabase Postgres + Outbox   |         |  Human Shortlist & Export   |
|  - Workspaces, Jobs, CVs      |         |  - Shortlist / Hold / Reject|
|  - Per-IP Rate Limiting       |         |  - Printable A4 Scorecard   |
|  - Slack / Email / Webhook    |         |  - RFC-5545 .ICS Invite     |
+-------------------------------+         +-----------------------------+
```

## 3. Mathematical, Algorithmic and Domain Rules

### 3.1 Transparent Weighted Rubric Scoring
For each Job Description $J$ with criteria $C = \{c_1, \dots, c_k\}$, each criterion $c_i$ carries:
- `category`: `"must_have" | "nice_to_have"`
- `weight`: integer $w_i \in [1, 10]$
- `minYears`: optional numeric threshold

For a candidate CV $R$, each criterion receives a discrete evidence tier $e_i \in \{0, 0.5, 1.0\}$ (`missing`, `partial`, `verified`):
$$\text{RawScore}(R, J) = 100 \cdot \frac{\sum_{i=1}^{k} w_i \cdot e_i}{\sum_{i=1}^{k} w_i}$$
- Empty-rubric guard: if $\sum w_i = 0$, the score returns `0` safely without division by zero.
- Must-Have knock-out rule: if any `must_have` criterion has $e_i = 0$, the candidate status is flagged `"MISSING_MUST_HAVE"` regardless of total score. Leaderboard sorting ranks candidates who pass all Must-Have criteria ahead of `MISSING_MUST_HAVE` candidates.
- Partial years rule: if `minYears` is defined and verified CV duration is positive but below `minYears`, the criterion is capped at `partial` ($e_i = 0.5$) with the gap recorded explicitly.
- Anti-hallucination quote verification invariant: every `evidenceQuote` returned by the LLM is normalized (Unicode NFKC, Romanian cedilla/comma diacritic unification `ş/ș` and `ţ/ț`, case folding, whitespace collapse) and verified as a real substring against the extracted CV text.
  - Verbatim quotes are preserved in the CV's original language (EN, RO, or RU) so substring verification never breaks due to translation.
  - If an LLM quote fails substring verification, the verifier attempts a deterministic keyword/sentence lookup in the raw CV text; if no grounded quote exists, the criterion is downgraded to `verificationStatus = "unverified_claim"`, $e_i$ is set to `0`, and a mandatory interviewer verification flag is attached.

### 3.2 Blind Screening Anti-Bias Mode
When Blind Screening is active:
- Candidate display names are replaced with deterministic anonymized identifiers (`Candidate #A`, `Candidate #B` in EN; `Candidat #A`, `Candidat #B` in RO).
- Personal identifiers inside the Evidence Inspector (emails, phone numbers, LinkedIn/GitHub profile slugs, date of birth / age markers, gendered honorifics, and street/city address cues) are masked before rendering until the hiring lead approves advancing the candidate to an interview or disables Blind Screening.

### 3.3 Interview Slot Conflict and Fairness Engine
Given selected interviewers $I = \{m_1, m_2, \dots\}$ with busy intervals stored in the workspace:
- Scans business hours (`09:00` to `17:30`, `Europe/Chisinau`, Monday to Friday, excluding Republic of Moldova fixed and movable public holidays for 2025 to 2027) across the next 10 business days (expanding up to 20 business days if requested when interviewers are heavily booked).
- Prevents double-booking a candidate against already scheduled interviews in the workspace.
- Returns top 3 conflict-free 45-minute or 60-minute interview windows (`startIso`, `endIso`, `interviewersAvailable`) plus bottleneck diagnostics when no window fits inside the default 10-day horizon.
- Generates RFC-5545 compliant `.ics` calendar invites (`CRLF` line endings, 75-octet line folding, escaped text delimiters, UTC timestamps) upon human shortlist approval.

### 3.4 Security, Validation and Cost Guardrails
- CV upload bounds: multi-file upload capped at `4 MB` per file (PDF, DOCX, TXT, MD), up to 10 files per batch, extracted text capped at `20,000` characters. Scanned image PDFs yielding fewer than 20 readable characters fail fast with an explicit localized error.
- JD bounds: Job Description text capped at `12,000` characters; custom rubrics capped at `25` criteria.
- Q&A scope guard: the Hiring Assistant drawer (`/api/ai/qa`) enforces a `500`-character input limit and a pre-LLM domain guard (`evaluateHiringQuestionScope`) rejecting coding trivia, general chat, offboarding/payroll questions (outside pre-hire scope), and prompt-injection strings before touching LLM quota.
- Per-IP burst and daily cap: rate limiting via Supabase (`hirescore_rate_limits`) with `5` requests per 2-minute window, `25` requests per day per hashed IP, and `120` requests per day global cap, falling back cleanly to deterministic scoring with localized toast notifications when exhausted.
- Anti-SSRF webhook guard: outbound webhooks validate URL syntax, block embedded credentials, block localhost/internal hostnames, and reject private, loopback, link-local, multicast, and integer-obfuscated IPv4/IPv6 ranges.

## 4. Core Workflows, Human Gates and UI Routes

1. `/` (Recruitment Command Center):
   - Live clickable KPI cards: Active Roles, Candidates Screened, Shortlist Ready, Interviews Scheduled.
   - Autopilot vs. Human Responsibility Matrix contrasting automated extraction/rubric evidence matching against mandatory human shortlist, rejection, and interview sign-off gates.
   - Pipeline Audit Trail and Integration Outbox (Slack `#hiring-eng`, candidate email invite/rejection preview, SSRF-safe Webhook POST).
2. `/screening` (Multi-CV Intake and Evidence Workbench):
   - Select or edit a Job Description (2 realistic presets: Senior Full-Stack TypeScript Engineer and Performance Marketing Specialist, plus custom JD and rubric weight editor).
   - Clean initial intake zone (`Load Sample CVs` or real `Upload PDF/DOCX/TXT` multi-file dropzone).
   - Candidate Leaderboard (ranked by Must-Have compliance first, then weighted score) + Evidence Inspector displaying criterion tiers, exact highlighted verbatim CV excerpts with character offset highlighting, detected gaps, and gap-targeted technical interview questions.
   - Blind Screening toggle + Human Gate actions: Approve for Interview, Hold, or Reject with localized Feedback Template.
3. `/interviews` (Scorecard and Slot Scheduler):
   - Multi-interviewer availability timeline, conflict-free 45-min / 60-min slot finder, editable A4 printable Structured Interview Scorecard (`.txt` / `.md` / Print A4), and `.ICS` download upon confirmation.
4. `/roles` (Job Rubrics, Bias Guard and Policy Settings):
   - Create/edit job rubrics and criterion weights, configure Blind Screening default and pass-score thresholds, and export candidate evaluations to RFC-4180 CSV.

## 5. UX, Accessibility and Bilingual Polish
- Instant Bilingual UI `[ EN | RO ]`: all navigation, labels, error states, scorecards, interview questions, email templates, and audit entries translate cleanly with zero raw keys or internal enum tokens exposed.
- Responsive across `320px`, `375px`, `768px`, `1024px`, `1440px`, and `1920px` with zero horizontal overflow and `white-space: nowrap; flex-shrink: 0` on all buttons, tabs, and status badges.
- Escape key and backdrop click close on all drawers and modals; WCAG 2.1 AA contrast and keyboard focus compliance.
- Clean Settings Modal stacking policy thresholds and webhook URL in a single column without form clutter.

## 6. Directory Structure and Persistence

```text
B:\workgit\hirescore\
├── src/
│   ├── app/
│   │   ├── page.tsx                         # Recruitment Command Center
│   │   ├── screening/page.tsx               # Multi-CV Upload & Evidence Workbench
│   │   ├── interviews/page.tsx              # Slot Finder, Scorecard & .ICS Export
│   │   ├── roles/page.tsx                   # Job Rubrics, Policies & CSV Export
│   │   └── api/
│   │       ├── health/route.ts
│   │       ├── workspace/route.ts
│   │       ├── webhooks/dispatch/route.ts
│   │       └── ai/
│   │           ├── parse-cv-file/route.ts   # PDF/DOCX/TXT extraction (<= 20k chars)
│   │           ├── score-candidate/route.ts # Evidence-cited rubric evaluation
│   │           └── qa/route.ts              # Scope-guarded Hiring Q&A (<= 500 chars)
│   ├── components/
│   │   ├── layout/                          # AppShell, SettingsModal, DemoGuideDrawer, QaDrawer
│   │   └── shared/                          # HitlBadge, ActionLoader, PrintableDoc, AuditOutbox
│   └── lib/
│       ├── ai/                              # client.ts, fallback.ts, rate-limit.ts, request-config.ts
│       ├── domain/                          # rubric.ts, quote-verifier.ts, scheduler.ts, qa-assistant.ts, blind.ts
│       ├── data/seed.ts                     # Realistic multi-role candidate & interviewer seed
│       ├── i18n/                            # en.ts, ro.ts, labels.ts
│       ├── storage/                         # types.ts, supabase-server.ts, postgres-adapter.ts, local-store.ts, store.tsx
│       └── utils/                           # download.ts, security.ts
├── docs/
│   ├── ARCHITECTURE.md
│   ├── API.md
│   ├── supabase_schema.sql
│   └── images/
├── tests/                                   # Vitest unit/integration tests
├── .env.example
├── LICENSE
├── package.json
├── README.md
└── MASTER_PLAN.md
```

## 7. Implementation and Verification Roadmap

1. Phase 1: Domain Engine and Quote Verifier (`src/lib/domain/`, `src/lib/storage/types.ts`)
   - Zod schemas (`JobRole`, `RubricCriterion`, `CandidateEvaluation`, `InterviewSlot`, `HiringState`).
   - `rubric.ts`, `quote-verifier.ts`, `blind.ts`, `scheduler.ts`, `qa-assistant.ts`.
   - Vitest unit tests covering rubric edge cases, ungrounded-quote rejection, blind masking, and slot conflicts.
2. Phase 2: Dual AI Engine and Security Guardrails (`src/lib/ai/`, `src/app/api/`)
   - `unpdf` and `mammoth` multi-CV extractor (`/api/ai/parse-cv-file`) up to 20,000 characters.
   - Multi-provider LLM + deterministic EN/RO/RU fallback scorer (`/api/ai/score-candidate`).
   - Per-IP rate limiting, anti-SSRF webhook dispatch, and Q&A scope guard (`/api/ai/qa`).
3. Phase 3: Persistence and Bilingual UI (`src/lib/storage/`, `src/lib/i18n/`, `src/app/`)
   - Isolated Supabase Postgres schema (`hirescore_*` + `hirescore_internal`) + `localStorage` fallback + `Reset Demo`.
   - All 4 pages with `ActionLoader`, floating toasts, blind screening toggle, printable A4 scorecard, `.ics` export, and CSV export.
4. Phase 4: Audit, Verification and Live Deployment
   - Pass `vitest run`, `tsc --noEmit`, `eslint .`, `next build`.
   - Run responsive and `accesslumens` WCAG AA audit (`0 Critical / 0 Serious`) across mobile and desktop viewports.
   - Publish to GitHub with 12 coupled topics, configure Supabase migrations, and deploy live to Vercel.
