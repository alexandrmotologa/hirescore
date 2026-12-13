import { maskBlindText } from "./blind";
import {
  CandidateEvaluation,
  Interviewer,
  JobRole,
  ScheduledInterview,
} from "../storage/types";

export const HR_AUTOPILOT_ONBOARDING_URL =
  "https://hr-autopilot-three.vercel.app/onboarding";

export interface HrAutopilotHandoffPayload {
  sourceSystem: "hirescore";
  exportedAt: string;
  blindMasked: boolean;
  fullName: string;
  email: string;
  targetRole: string;
  department: string;
  verifiedSkills: string[];
  rubricScore: number;
  mustHavePassed: boolean;
  decision: CandidateEvaluation["decision"];
  scheduledInterview: {
    id: string;
    startIso: string;
    endIso: string;
    durationMinutes: 45 | 60;
    meetingLink: string;
    panel: string[];
    recommendation: ScheduledInterview["recommendation"];
  } | null;
  summary: string;
}

/**
 * Builds a unidirectional JSON handoff payload for HR Autopilot onboarding intake,
 * respecting Blind Screening masking whenever candidate identity is protected.
 */
export function buildHrAutopilotHandoffPayload(params: {
  candidate: CandidateEvaluation;
  displayName: string;
  isMasked: boolean;
  role: JobRole;
  scheduledInterview: ScheduledInterview | null;
  interviewers: Interviewer[];
}): HrAutopilotHandoffPayload {
  const {
    candidate,
    displayName,
    isMasked,
    role,
    scheduledInterview,
    interviewers,
  } = params;

  const verifiedSkills = candidate.criterionResults
    .filter((item) => item.tier === "verified" || item.tier === "partial")
    .map((item) => item.label);

  const panelNames = scheduledInterview
    ? interviewers
        .filter((m) => scheduledInterview.interviewerIds.includes(m.id))
        .map((m) => m.fullName)
    : [];

  const sanitizedNotes = scheduledInterview?.scorecardNotes.trim()
    ? isMasked
      ? maskBlindText(scheduledInterview.scorecardNotes.trim(), candidate)
      : scheduledInterview.scorecardNotes.trim()
    : "";

  const summaryParts = [
    `Weighted rubric score: ${candidate.weightedScore.toFixed(1)}/100.`,
    candidate.mustHavePassed
      ? "All Must-Have criteria verified."
      : "Missing one or more Must-Have criteria.",
    verifiedSkills.length > 0
      ? `Verified skills: ${verifiedSkills.join(", ")}.`
      : "No verified skills logged.",
  ];

  if (scheduledInterview) {
    summaryParts.push(
      `Interview scheduled (${scheduledInterview.startIso.slice(0, 16).replace("T", " ")} UTC) with ${panelNames.join(", ") || "panel"}.`
    );
  }
  if (sanitizedNotes) {
    summaryParts.push(`Panel notes: ${sanitizedNotes}`);
  }

  return {
    sourceSystem: "hirescore",
    exportedAt: new Date().toISOString(),
    blindMasked: isMasked,
    fullName: isMasked ? displayName : candidate.fullName,
    email: isMasked ? "[EMAIL REDACTED]" : candidate.email,
    targetRole: role.title,
    department: role.department,
    verifiedSkills,
    rubricScore: Number(candidate.weightedScore.toFixed(1)),
    mustHavePassed: candidate.mustHavePassed,
    decision: candidate.decision,
    scheduledInterview: scheduledInterview
      ? {
          id: scheduledInterview.id,
          startIso: scheduledInterview.startIso,
          endIso: scheduledInterview.endIso,
          durationMinutes: scheduledInterview.durationMinutes,
          meetingLink: scheduledInterview.meetingLink,
          panel: panelNames,
          recommendation: scheduledInterview.recommendation,
        }
      : null,
    summary: summaryParts.join(" "),
  };
}

/**
 * Formats an HR Autopilot intake-compatible plain-text onboarding brief.
 */
export function formatHrAutopilotOnboardingBrief(
  payload: HrAutopilotHandoffPayload
): string {
  return [
    `Candidate: ${payload.fullName}`,
    `Email: ${payload.email || "Not provided"}`,
    `Target Role: ${payload.targetRole}`,
    `Department: ${payload.department}`,
    `Summary: ${payload.summary}`,
  ].join("\n");
}
