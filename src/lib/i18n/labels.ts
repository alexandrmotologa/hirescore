import {
  AiEngineUsed,
  CandidateDecision,
  CandidateStatus,
  CriterionCategory,
  EvidenceTier,
  Locale,
  OutboxMessage,
  ScheduledInterview,
  VerificationStatus,
} from "../storage/types";

export function formatCandidateStatus(
  status: CandidateStatus,
  locale: Locale
): string {
  const map: Record<CandidateStatus, { en: string; ro: string }> = {
    READY_FOR_REVIEW: { en: "Ready for Review", ro: "Gata de Revizuire" },
    MISSING_MUST_HAVE: { en: "Missing Must-Have", ro: "Criteriu Obligatoriu Lipsă" },
    SHORTLISTED: { en: "Shortlisted", ro: "Pe Lista Scurtă" },
    ON_HOLD: { en: "On Hold", ro: "În Așteptare" },
    REJECTED: { en: "Rejected", ro: "Respins" },
    INTERVIEW_SCHEDULED: { en: "Interview Scheduled", ro: "Interviu Programat" },
  };
  return map[status][locale];
}

export function formatCandidateDecision(
  decision: CandidateDecision,
  locale: Locale
): string {
  const map: Record<CandidateDecision, { en: string; ro: string }> = {
    pending: { en: "Pending Decision", ro: "Decizie în Așteptare" },
    shortlist: { en: "Shortlisted", ro: "Listă Scurtă" },
    hold: { en: "On Hold", ro: "În Așteptare" },
    reject: { en: "Rejected", ro: "Respins" },
  };
  return map[decision][locale];
}

export function formatEvidenceTier(tier: EvidenceTier, locale: Locale): string {
  const map: Record<EvidenceTier, { en: string; ro: string }> = {
    verified: { en: "Verified", ro: "Verificat" },
    partial: { en: "Partial", ro: "Parțial" },
    missing: { en: "Missing", ro: "Lipsă" },
  };
  return map[tier][locale];
}

export function formatVerificationStatus(
  status: VerificationStatus,
  locale: Locale
): string {
  const map: Record<VerificationStatus, { en: string; ro: string }> = {
    verified_quote: { en: "Exact Quote Verified", ro: "Citat Exact Verificat" },
    unverified_claim: { en: "Unverified Claim", ro: "Afirmație Neverificată" },
    missing: { en: "Not Evidenced", ro: "Neevidiențiat" },
  };
  return map[status][locale];
}

export function formatCriterionCategory(
  cat: CriterionCategory,
  locale: Locale
): string {
  if (cat === "must_have") {
    return locale === "ro" ? "Obligatoriu" : "Must-Have";
  }
  return locale === "ro" ? "Opțional" : "Nice-to-Have";
}

export function formatRecommendation(
  rec: ScheduledInterview["recommendation"],
  locale: Locale
): string {
  const map: Record<ScheduledInterview["recommendation"], { en: string; ro: string }> = {
    pending: { en: "Pending Evaluation", ro: "Evaluare în Așteptare" },
    strong_hire: { en: "Strong Hire", ro: "Recomandare Fermă" },
    hire: { en: "Hire", ro: "Recomandat" },
    no_hire: { en: "Do Not Advance", ro: "Nerecomandat" },
  };
  return map[rec][locale];
}

export function formatEngineLabel(engine: AiEngineUsed, locale: Locale): string {
  if (engine === "deterministic-fallback") {
    return locale === "ro" ? "Motor Determinist EN/RO/RU" : "Deterministic EN/RO/RU";
  }
  if (engine === "gemini") return "Gemini AI + Substring Guard";
  if (engine === "openai") return "OpenAI + Substring Guard";
  return "Anthropic + Substring Guard";
}

export function formatChannelLabel(
  channel: OutboxMessage["channel"],
  locale: Locale
): string {
  const map: Record<OutboxMessage["channel"], { en: string; ro: string }> = {
    slack: { en: "Slack", ro: "Slack" },
    email: { en: "Email", ro: "Email" },
    webhook: { en: "Webhook", ro: "Webhook" },
  };
  return map[channel][locale];
}

export function formatDeliveryStatus(
  status: OutboxMessage["deliveryStatus"],
  locale: Locale
): string {
  const map: Record<OutboxMessage["deliveryStatus"], { en: string; ro: string }> = {
    sent: { en: "Delivered", ro: "Trimis" },
    queued: { en: "Draft Queued", ro: "În Coadă" },
    failed: { en: "Delivery Failed", ro: "Eșuat" },
  };
  return map[status][locale];
}
