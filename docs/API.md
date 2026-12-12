# API Reference

All endpoints run as Next.js App Router Route Handlers under `src/app/api/`.

## `GET /api/health`
Returns runtime health status, storage mode (`supabase` or `local-fallback`), and configured AI provider mode (`gemini`, `openai`, `anthropic`, or `deterministic`). Never exposes secret values.

## `GET /api/workspace?workspaceId=default`
Loads the workspace state (`roles`, `candidates`, `interviewers`, `scheduledInterviews`, `auditLog`, `outbox`, `policy`, `metrics`) from Supabase Postgres, seeding baseline data if the workspace is new.

## `PUT /api/workspace`
Persists updated workspace state or executes workspace reset (`{ action: "reset", workspaceId }`) validated against `HiringStateSchema`.

## `POST /api/ai/parse-cv-file`
Accepts `multipart/form-data` with one `file` field (`.pdf`, `.docx`, `.txt`, `.md`, 1 byte to 4 MB). Extracts readable text via `unpdf` or `mammoth` capped at 20,000 characters, rejects scanned image PDFs with fewer than 20 readable characters (`422`), detects CV language (`en`, `ro`, `ru`), and extracts candidate metadata (name, email, phone, years of experience, detected skills).

## `POST /api/ai/score-candidate`
Scores a candidate CV (`<= 20,000` chars) against a `JobRole` rubric using the configured LLM provider (or deterministic fallback if keys are omitted or rate-limited). Runs strict Zod validation and substring quote verification (`verifyCriterionEvidence`) before returning:
- `evaluation`: `CandidateEvaluation` with verified quotes, character offsets, `MISSING_MUST_HAVE` flag, gap summary, and gap-targeted technical interview questions (`en` and `ro`).
- `engineUsed` and `noticeReason`: transparently informs the client whether live LLM or deterministic fallback ran.

## `POST /api/ai/qa`
Scope-guarded Hiring Assistant endpoint capped at 500 characters per question (`question`, `locale`, `stateSummary`). Evaluates `evaluateHiringQuestionScope` pre-LLM to block off-topic prompts, post-hire leave/payroll queries, and prompt-injection patterns before invoking rate-limited AI or deterministic state-grounded answers.

## `POST /api/webhooks/dispatch`
Validates outbound webhook URLs with `validatePublicWebhookUrl` (blocking localhost, `.internal`/`.local`, embedded credentials, numeric obfuscated IPs, and private/reserved IPv4/IPv6 ranges) and forwards sanitized shortlist or interview scheduling events.
