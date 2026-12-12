import { z } from "zod";

export const LocaleSchema = z.enum(["en", "ro"]);
export type Locale = z.infer<typeof LocaleSchema>;

export const AiProviderChoiceSchema = z.enum([
  "auto",
  "gemini",
  "openai",
  "anthropic",
  "deterministic",
]);
export type AiProviderChoice = z.infer<typeof AiProviderChoiceSchema>;

export const AiEngineUsedSchema = z.enum([
  "gemini",
  "openai",
  "anthropic",
  "deterministic-fallback",
]);
export type AiEngineUsed = z.infer<typeof AiEngineUsedSchema>;

export const AiNoticeReasonSchema = z.enum([
  "none",
  "no_key",
  "rate_limited",
  "provider_error",
  "out_of_scope",
  "schema_repair",
]);
export type AiNoticeReason = z.infer<typeof AiNoticeReasonSchema>;

export const CriterionCategorySchema = z.enum(["must_have", "nice_to_have"]);
export type CriterionCategory = z.infer<typeof CriterionCategorySchema>;

export const EvidenceTierSchema = z.enum(["missing", "partial", "verified"]);
export type EvidenceTier = z.infer<typeof EvidenceTierSchema>;

export const VerificationStatusSchema = z.enum([
  "verified_quote",
  "unverified_claim",
  "missing",
]);
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;

export const RubricCriterionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1).max(160),
  labelRo: z.string().min(1).max(160),
  category: CriterionCategorySchema,
  weight: z.number().int().min(1).max(10),
  minYears: z.number().min(0).max(30).nullable().optional(),
  keywords: z.array(z.string().min(1)).default([]),
});
export type RubricCriterion = z.infer<typeof RubricCriterionSchema>;

export const JobRoleSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(2).max(160),
  titleRo: z.string().min(2).max(160),
  department: z.string().min(1).max(80),
  location: z.string().min(1).max(100),
  jdText: z.string().min(20).max(12000),
  criteria: z.array(RubricCriterionSchema).min(1).max(25),
  status: z.enum(["active", "paused", "closed"]).default("active"),
});
export type JobRole = z.infer<typeof JobRoleSchema>;

export const CriterionEvidenceSchema = z.object({
  criterionId: z.string().min(1),
  label: z.string().min(1),
  labelRo: z.string().min(1),
  category: CriterionCategorySchema,
  weight: z.number().int().min(1).max(10),
  tier: EvidenceTierSchema,
  verificationStatus: VerificationStatusSchema,
  evidenceQuote: z.string().nullable(),
  matchStart: z.number().int().min(0).nullable(),
  matchEnd: z.number().int().min(0).nullable(),
  rationaleEn: z.string(),
  rationaleRo: z.string(),
  detectedYears: z.number().min(0).max(40).nullable(),
  gapFlag: z.boolean(),
});
export type CriterionEvidence = z.infer<typeof CriterionEvidenceSchema>;

export const InterviewQuestionSchema = z.object({
  id: z.string().min(1),
  criterionId: z.string().min(1),
  questionEn: z.string().min(5),
  questionRo: z.string().min(5),
  probingGoalEn: z.string().min(5),
  probingGoalRo: z.string().min(5),
  severity: z.enum(["critical_gap", "unverified_claim", "depth_check"]),
});
export type InterviewQuestion = z.infer<typeof InterviewQuestionSchema>;

export const CandidateStatusSchema = z.enum([
  "READY_FOR_REVIEW",
  "MISSING_MUST_HAVE",
  "SHORTLISTED",
  "ON_HOLD",
  "REJECTED",
  "INTERVIEW_SCHEDULED",
]);
export type CandidateStatus = z.infer<typeof CandidateStatusSchema>;

export const CandidateDecisionSchema = z.enum([
  "pending",
  "shortlist",
  "hold",
  "reject",
]);
export type CandidateDecision = z.infer<typeof CandidateDecisionSchema>;

export const CandidateEvaluationSchema = z.object({
  id: z.string().min(1),
  roleId: z.string().min(1),
  fullName: z.string().min(1).max(160),
  email: z.string().max(160).default(""),
  phone: z.string().max(60).default(""),
  location: z.string().max(120).default(""),
  fileName: z.string().min(1).max(200),
  detectedLanguage: z.enum(["en", "ro", "ru"]).default("en"),
  rawCvText: z.string().min(20).max(20000),
  yearsExperience: z.number().min(0).max(50),
  weightedScore: z.number().min(0).max(100),
  mustHavePassed: z.boolean(),
  status: CandidateStatusSchema,
  decision: CandidateDecisionSchema,
  decisionNote: z.string().default(""),
  decidedBy: z.string().nullable().default(null),
  decidedAt: z.string().nullable().default(null),
  criterionResults: z.array(CriterionEvidenceSchema),
  interviewQuestions: z.array(InterviewQuestionSchema),
  engineUsed: AiEngineUsedSchema.default("deterministic-fallback"),
  screenedAt: z.string(),
});
export type CandidateEvaluation = z.infer<typeof CandidateEvaluationSchema>;

export const BusyIntervalSchema = z.object({
  startIso: z.string().min(10),
  endIso: z.string().min(10),
  label: z.string().min(1).max(120),
});
export type BusyInterval = z.infer<typeof BusyIntervalSchema>;

export const InterviewerSchema = z.object({
  id: z.string().min(1),
  fullName: z.string().min(2).max(120),
  roleTitle: z.string().min(2).max(120),
  roleTitleRo: z.string().min(2).max(120),
  email: z.string().email(),
  busyIntervals: z.array(BusyIntervalSchema).default([]),
});
export type Interviewer = z.infer<typeof InterviewerSchema>;

export const ScheduledInterviewSchema = z.object({
  id: z.string().min(1),
  candidateId: z.string().min(1),
  roleId: z.string().min(1),
  interviewerIds: z.array(z.string().min(1)).min(1),
  startIso: z.string().min(10),
  endIso: z.string().min(10),
  durationMinutes: z.union([z.literal(45), z.literal(60)]),
  meetingLink: z.string().max(300).default(""),
  scorecardNotes: z.string().default(""),
  ratings: z.record(z.string(), z.number().int().min(1).max(5)).default({}),
  recommendation: z
    .enum(["pending", "strong_hire", "hire", "no_hire"])
    .default("pending"),
  status: z.enum(["scheduled", "completed", "cancelled"]).default("scheduled"),
  createdAt: z.string(),
});
export type ScheduledInterview = z.infer<typeof ScheduledInterviewSchema>;

export const AuditEventSchema = z.object({
  id: z.string().min(1),
  timestamp: z.string(),
  actor: z.enum(["autopilot", "human"]),
  actorName: z.string().min(1),
  workflow: z.enum(["screening", "shortlist", "interview", "rubric", "qa"]),
  summaryEn: z.string(),
  summaryRo: z.string(),
  minutesSaved: z.number().int().min(0).default(0),
});
export type AuditEvent = z.infer<typeof AuditEventSchema>;

export const OutboxMessageSchema = z.object({
  id: z.string().min(1),
  timestamp: z.string(),
  channel: z.enum(["slack", "email", "webhook"]),
  recipient: z.string(),
  subject: z.string(),
  subjectRo: z.string().optional(),
  bodyPreview: z.string(),
  bodyPreviewRo: z.string().optional(),
  payloadJson: z.record(z.string(), z.unknown()).default({}),
  deliveryStatus: z.enum(["queued", "sent", "failed"]).default("queued"),
  workflow: z.enum(["screening", "shortlist", "interview", "rubric"]),
});
export type OutboxMessage = z.infer<typeof OutboxMessageSchema>;

export const CompanyPolicySchema = z.object({
  passScoreThreshold: z.number().min(30).max(95).default(70),
  blindModeDefault: z.boolean().default(false),
  defaultInterviewDuration: z.union([z.literal(45), z.literal(60)]).default(60),
  webhookUrl: z.string().max(500).default(""),
});
export type CompanyPolicy = z.infer<typeof CompanyPolicySchema>;

export const HiringStateSchema = z.object({
  version: z.number().int().min(1).default(1),
  locale: LocaleSchema.default("en"),
  blindMode: z.boolean().default(false),
  selectedRoleId: z.string().min(1),
  roles: z.array(JobRoleSchema).min(1),
  candidates: z.array(CandidateEvaluationSchema),
  interviewers: z.array(InterviewerSchema),
  scheduledInterviews: z.array(ScheduledInterviewSchema),
  auditLog: z.array(AuditEventSchema),
  outbox: z.array(OutboxMessageSchema),
  policy: CompanyPolicySchema,
  metrics: z.object({
    automatedTasksCount: z.number().int().min(0),
    minutesSavedTotal: z.number().int().min(0),
  }),
});
export type HiringState = z.infer<typeof HiringStateSchema>;

export interface ParsedCvProfile {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  detectedLanguage: "en" | "ro" | "ru";
  yearsExperience: number;
  skills: string[];
}
