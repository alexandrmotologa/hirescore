import { createSeedState } from "../data/seed";
import { recalculateCandidateForRole } from "../domain/rubric";
import {
  AuditEvent,
  CandidateDecision,
  CandidateEvaluation,
  CompanyPolicy,
  HiringState,
  HiringStateSchema,
  JobRole,
  OutboxMessage,
  ScheduledInterview,
} from "./types";

const STORAGE_KEY_PREFIX = "hirescore_state_v1";

export interface HiringDataStore {
  loadState(): Promise<HiringState>;
  saveState(state: HiringState): Promise<void>;
  resetState(): Promise<HiringState>;
}

export class LocalDemoStore implements HiringDataStore {
  private readonly storageKey: string;

  constructor(workspaceId = "default") {
    this.storageKey = `${STORAGE_KEY_PREFIX}:${workspaceId}`;
  }

  async loadState(): Promise<HiringState> {
    if (typeof window === "undefined") {
      return createSeedState();
    }
    try {
      const raw = window.localStorage.getItem(this.storageKey);
      if (!raw) {
        const seed = createSeedState();
        window.localStorage.setItem(this.storageKey, JSON.stringify(seed));
        return seed;
      }
      const parsed = HiringStateSchema.safeParse(JSON.parse(raw));
      if (!parsed.success) {
        const seed = createSeedState();
        window.localStorage.setItem(this.storageKey, JSON.stringify(seed));
        return seed;
      }
      return parsed.data;
    } catch {
      return createSeedState();
    }
  }

  async saveState(state: HiringState): Promise<void> {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(this.storageKey, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted browsing contexts
    }
  }

  async resetState(): Promise<HiringState> {
    const seed = createSeedState();
    await this.saveState(seed);
    return seed;
  }
}

export function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function applyAddCandidateEvaluation(
  state: HiringState,
  payload: Omit<
    CandidateEvaluation,
    "id" | "decision" | "decisionNote" | "decidedBy" | "decidedAt" | "screenedAt"
  >
): { state: HiringState; replacedExisting: boolean } {
  const nowIso = new Date().toISOString();
  const existingIdx = state.candidates.findIndex(
    (c) =>
      c.roleId === payload.roleId &&
      (c.fileName.toLowerCase() === payload.fileName.toLowerCase() ||
        (payload.email && c.email.toLowerCase() === payload.email.toLowerCase()))
  );

  const existing = existingIdx >= 0 ? state.candidates[existingIdx] : null;

  const candidate: CandidateEvaluation = {
    ...payload,
    id: existing ? existing.id : makeId("cand"),
    decision: existing ? existing.decision : "pending",
    decisionNote: existing ? existing.decisionNote : "",
    decidedBy: existing ? existing.decidedBy : null,
    decidedAt: existing ? existing.decidedAt : null,
    status:
      existing && existing.decision !== "pending"
        ? existing.status
        : payload.status,
    screenedAt: nowIso,
  };

  const role = state.roles.find((r) => r.id === payload.roleId);
  const verifiedCount = payload.criterionResults.filter(
    (c) => c.verificationStatus === "verified_quote"
  ).length;

  const audit: AuditEvent = {
    id: makeId("aud"),
    timestamp: nowIso,
    actor: "autopilot",
    actorName:
      payload.engineUsed === "deterministic-fallback"
        ? "Deterministic Scorer"
        : `Evidence Scorer (${payload.engineUsed})`,
    workflow: "screening",
    summaryEn: `${existing ? "Re-screened" : "Screened"} ${candidate.fullName} for ${role?.title ?? "Role"} (${candidate.weightedScore}/100, ${verifiedCount} verified quotes).`,
    summaryRo: `${existing ? "Reevaluat" : "Evaluat"} ${candidate.fullName} pentru ${role?.titleRo ?? "Rol"} (${candidate.weightedScore}/100, ${verifiedCount} citate verificate).`,
    minutesSaved: 18,
  };

  const nextCandidates = existing
    ? [
        candidate,
        ...state.candidates.filter((c) => c.id !== existing.id),
      ]
    : [candidate, ...state.candidates];

  return {
    replacedExisting: Boolean(existing),
    state: {
      ...state,
      candidates: nextCandidates,
      auditLog: [audit, ...state.auditLog].slice(0, 60),
      metrics: {
        automatedTasksCount: state.metrics.automatedTasksCount + 1,
        minutesSavedTotal: state.metrics.minutesSavedTotal + 18,
      },
    },
  };
}

export function applyCandidateDecision(
  state: HiringState,
  params: {
    candidateId: string;
    decision: Exclude<CandidateDecision, "pending">;
    note: string;
    actorName: string;
  }
): HiringState {
  const nowIso = new Date().toISOString();
  const target = state.candidates.find((c) => c.id === params.candidateId);
  if (!target) return state;

  const statusMap: Record<Exclude<CandidateDecision, "pending">, CandidateEvaluation["status"]> = {
    shortlist: "SHORTLISTED",
    hold: "ON_HOLD",
    reject: "REJECTED",
  };

  const nextCandidates = state.candidates.map((c) =>
    c.id === params.candidateId
      ? {
          ...c,
          decision: params.decision,
          status:
            c.status === "INTERVIEW_SCHEDULED" && params.decision === "shortlist"
              ? "INTERVIEW_SCHEDULED"
              : statusMap[params.decision],
          decisionNote: params.note,
          decidedBy: params.actorName,
          decidedAt: nowIso,
        }
      : c
  );

  const role = state.roles.find((r) => r.id === target.roleId);
  const missingList = target.criterionResults
    .filter((cr) => cr.tier === "missing" || cr.verificationStatus === "unverified_claim")
    .map((cr) => cr.label);

  const outboxMessages: OutboxMessage[] = [];
  if (params.decision === "shortlist") {
    outboxMessages.push({
      id: makeId("out"),
      timestamp: nowIso,
      channel: "slack",
      recipient: "#hiring-eng",
      subject: `Shortlist approved: ${target.fullName} (${target.weightedScore}/100)`,
      subjectRo: `Listă scurtă aprobată: ${target.fullName} (${target.weightedScore}/100)`,
      bodyPreview: `Ready for technical interview scheduling for ${role?.title ?? "Role"}.`,
      bodyPreviewRo: `Pregătit pentru programarea interviului tehnic pentru ${role?.titleRo ?? "Rol"}.`,
      payloadJson: {
        candidateId: target.id,
        roleId: target.roleId,
        weightedScore: target.weightedScore,
        decision: "shortlist",
      },
      deliveryStatus: "sent",
      workflow: "shortlist",
    });
  } else if (params.decision === "reject") {
    outboxMessages.push({
      id: makeId("out"),
      timestamp: nowIso,
      channel: "email",
      recipient: target.email || target.fullName,
      subject: `Application update: ${role?.title ?? "Open Role"}`,
      subjectRo: `Actualizare candidatură: ${role?.titleRo ?? "Rol activ"}`,
      bodyPreview: `Thank you for applying. At this stage we prioritized candidates covering: ${missingList.slice(0, 2).join(", ") || "core role requirements"}.`,
      bodyPreviewRo: `Mulțumim pentru aplicare. În această etapă am prioritizat candidaturi care acoperă: ${missingList.slice(0, 2).join(", ") || "cerințele de bază ale rolului"}.`,
      payloadJson: {
        candidateId: target.id,
        decision: "reject",
      },
      deliveryStatus: "queued",
      workflow: "shortlist",
    });
  }

  const audit: AuditEvent = {
    id: makeId("aud"),
    timestamp: nowIso,
    actor: "human",
    actorName: params.actorName,
    workflow: "shortlist",
    summaryEn: `Marked ${target.fullName} as ${params.decision.toUpperCase()}${params.note ? `: ${params.note}` : "."}`,
    summaryRo: `Decizie pentru ${target.fullName}: ${params.decision === "shortlist" ? "Listă scurtă" : params.decision === "hold" ? "În așteptare" : "Respins"}${params.note ? `: ${params.note}` : "."}`,
    minutesSaved: 8,
  };

  return {
    ...state,
    candidates: nextCandidates,
    auditLog: [audit, ...state.auditLog].slice(0, 60),
    outbox: [...outboxMessages, ...state.outbox].slice(0, 60),
    metrics: {
      automatedTasksCount: state.metrics.automatedTasksCount + 1,
      minutesSavedTotal: state.metrics.minutesSavedTotal + 8,
    },
  };
}

export function applyScheduleInterview(
  state: HiringState,
  params: {
    candidateId: string;
    roleId: string;
    interviewerIds: string[];
    startIso: string;
    endIso: string;
    durationMinutes: 45 | 60;
    meetingLink: string;
  }
): HiringState {
  const nowIso = new Date().toISOString();
  const candidate = state.candidates.find((c) => c.id === params.candidateId);
  const role = state.roles.find((r) => r.id === params.roleId);
  const panelNames = state.interviewers
    .filter((i) => params.interviewerIds.includes(i.id))
    .map((i) => i.fullName);

  const interview: ScheduledInterview = {
    id: makeId("sched"),
    candidateId: params.candidateId,
    roleId: params.roleId,
    interviewerIds: params.interviewerIds,
    startIso: params.startIso,
    endIso: params.endIso,
    durationMinutes: params.durationMinutes,
    meetingLink:
      params.meetingLink.trim() ||
      `https://meet.jit.si/hirescore-${params.candidateId.slice(-6)}`,
    scorecardNotes: "",
    ratings: {},
    recommendation: "pending",
    status: "scheduled",
    createdAt: nowIso,
  };

  const nextCandidates = state.candidates.map((c) =>
    c.id === params.candidateId
      ? {
          ...c,
          decision: "shortlist" as const,
          status: "INTERVIEW_SCHEDULED" as const,
          decidedBy: c.decidedBy ?? "Hiring Lead",
          decidedAt: c.decidedAt ?? nowIso,
        }
      : c
  );

  const outbox: OutboxMessage = {
    id: makeId("out"),
    timestamp: nowIso,
    channel: "email",
    recipient: candidate?.email || candidate?.fullName || "Candidate",
    subject: `Interview Invitation: ${role?.title ?? "Technical Panel"}`,
    subjectRo: `Invitație interviu: ${role?.titleRo ?? "Panel tehnic"}`,
    bodyPreview: `Scheduled for ${params.startIso} (${params.durationMinutes} min) with ${panelNames.join(", ")}. RFC-5545 .ics attached.`,
    bodyPreviewRo: `Programat pentru ${params.startIso} (${params.durationMinutes} min) cu ${panelNames.join(", ")}. Invitație .ics RFC-5545 atașată.`,
    payloadJson: {
      interviewId: interview.id,
      candidateId: params.candidateId,
      startIso: params.startIso,
      interviewerIds: params.interviewerIds,
    },
    deliveryStatus: "sent",
    workflow: "interview",
  };

  const audit: AuditEvent = {
    id: makeId("aud"),
    timestamp: nowIso,
    actor: "human",
    actorName: "Hiring Lead",
    workflow: "interview",
    summaryEn: `Scheduled ${params.durationMinutes}-min conflict-free interview for ${candidate?.fullName ?? "Candidate"} with ${panelNames.join(", ")}.`,
    summaryRo: `Programat interviu fără conflict (${params.durationMinutes} min) pentru ${candidate?.fullName ?? "Candidat"} cu ${panelNames.join(", ")}.`,
    minutesSaved: 15,
  };

  return {
    ...state,
    candidates: nextCandidates,
    scheduledInterviews: [interview, ...state.scheduledInterviews],
    outbox: [outbox, ...state.outbox].slice(0, 60),
    auditLog: [audit, ...state.auditLog].slice(0, 60),
    metrics: {
      automatedTasksCount: state.metrics.automatedTasksCount + 1,
      minutesSavedTotal: state.metrics.minutesSavedTotal + 15,
    },
  };
}

export function applyUpdateInterviewScorecard(
  state: HiringState,
  interviewId: string,
  updates: {
    scorecardNotes: string;
    ratings: Record<string, number>;
    recommendation: ScheduledInterview["recommendation"];
    status: ScheduledInterview["status"];
  }
): HiringState {
  const nextInterviews = state.scheduledInterviews.map((s) =>
    s.id === interviewId ? { ...s, ...updates } : s
  );
  return {
    ...state,
    scheduledInterviews: nextInterviews,
  };
}

export function applyUpsertRole(state: HiringState, role: JobRole): HiringState {
  const exists = state.roles.some((r) => r.id === role.id);
  const nextRoles = exists
    ? state.roles.map((r) => (r.id === role.id ? role : r))
    : [...state.roles, role];
  const nextCandidates = state.candidates.map((cand) =>
    cand.roleId === role.id ? recalculateCandidateForRole(cand, role) : cand
  );
  const nowIso = new Date().toISOString();

  const audit: AuditEvent = {
    id: makeId("aud"),
    timestamp: nowIso,
    actor: "human",
    actorName: "Talent Lead",
    workflow: "rubric",
    summaryEn: `${exists ? "Updated" : "Created"} rubric for ${role.title} (${role.criteria.length} criteria).`,
    summaryRo: `${exists ? "Actualizată" : "Creată"} rubrica pentru ${role.titleRo} (${role.criteria.length} criterii).`,
    minutesSaved: 6,
  };

  return {
    ...state,
    selectedRoleId: role.id,
    roles: nextRoles,
    candidates: nextCandidates,
    auditLog: [audit, ...state.auditLog].slice(0, 60),
  };
}

export function applyUpdatePolicy(
  state: HiringState,
  policy: CompanyPolicy
): HiringState {
  return {
    ...state,
    policy,
    blindMode: policy.blindModeDefault,
  };
}
