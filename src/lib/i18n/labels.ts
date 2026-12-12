import {
  AiEngineUsed,
  CandidateDecision,
  CandidateStatus,
  CriterionCategory,
  EvidenceTier,
  OutboxMessage,
  ScheduledInterview,
  VerificationStatus,
} from "../storage/types";

export function formatCandidateStatus(status: CandidateStatus): string {
  const map: Record<CandidateStatus, string> = {
    READY_FOR_REVIEW: "Ready for Review",
    MISSING_MUST_HAVE: "Missing Must-Have",
    SHORTLISTED: "Shortlisted",
    ON_HOLD: "On Hold",
    REJECTED: "Rejected",
    INTERVIEW_SCHEDULED: "Interview Scheduled",
  };
  return map[status];
}

export function formatCandidateDecision(decision: CandidateDecision): string {
  const map: Record<CandidateDecision, string> = {
    pending: "Pending Decision",
    shortlist: "Shortlisted",
    hold: "On Hold",
    reject: "Rejected",
  };
  return map[decision];
}

export function formatEvidenceTier(tier: EvidenceTier): string {
  const map: Record<EvidenceTier, string> = {
    verified: "Verified",
    partial: "Partial",
    missing: "Missing",
  };
  return map[tier];
}

export function formatVerificationStatus(status: VerificationStatus): string {
  const map: Record<VerificationStatus, string> = {
    verified_quote: "Exact Quote Verified",
    unverified_claim: "Unverified Claim",
    missing: "Not Evidenced",
  };
  return map[status];
}

export function formatCriterionCategory(cat: CriterionCategory): string {
  return cat === "must_have" ? "Must-Have" : "Nice-to-Have";
}

export function formatRecommendation(
  rec: ScheduledInterview["recommendation"]
): string {
  const map: Record<ScheduledInterview["recommendation"], string> = {
    pending: "Pending Evaluation",
    strong_hire: "Strong Hire",
    hire: "Hire",
    no_hire: "Do Not Advance",
  };
  return map[rec];
}

export function formatEngineLabel(engine: AiEngineUsed): string {
  if (engine === "deterministic-fallback") {
    return "Deterministic EN/RO/RU";
  }
  if (engine === "gemini") return "Gemini AI + Substring Guard";
  if (engine === "openai") return "OpenAI + Substring Guard";
  return "Anthropic + Substring Guard";
}

export function formatChannelLabel(channel: OutboxMessage["channel"]): string {
  const map: Record<OutboxMessage["channel"], string> = {
    slack: "Slack",
    email: "Email",
    webhook: "Webhook",
  };
  return map[channel];
}

export function formatDeliveryStatus(
  status: OutboxMessage["deliveryStatus"]
): string {
  const map: Record<OutboxMessage["deliveryStatus"], string> = {
    sent: "Delivered",
    queued: "Draft Queued",
    failed: "Delivery Failed",
  };
  return map[status];
}
