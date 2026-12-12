import { createSeedState } from "../data/seed";
import {
  AuditEvent,
  CandidateEvaluation,
  CompanyPolicy,
  HiringState,
  HiringStateSchema,
  Interviewer,
  JobRole,
  Locale,
  OutboxMessage,
  ScheduledInterview,
} from "./types";

export interface SupabaseServerConfig {
  url: string;
  apiKey: string;
  serverSecret: string;
}

export function getSupabaseConfig(): SupabaseServerConfig | null {
  const url = process.env.SUPABASE_URL?.trim();
  const apiKey = process.env.SUPABASE_API_KEY?.trim();
  const serverSecret = process.env.HIRESCORE_SERVER_DB_SECRET?.trim();
  if (!url || !apiKey || !serverSecret) return null;
  return { url: url.replace(/\/$/, ""), apiKey, serverSecret };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

export function sanitizeWorkspaceId(raw?: string | null): string {
  const clean = (raw ?? "default").trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32);
  return clean || "default";
}

export async function sbFetch<T = unknown>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    throw new Error("Supabase server configuration is not available.");
  }

  const headers = new Headers(init.headers);
  headers.set("apikey", cfg.apiKey);
  headers.set("Authorization", `Bearer ${cfg.apiKey}`);
  headers.set("x-hirescore-server-secret", cfg.serverSecret);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${cfg.url}/rest/v1/${path}`, {
    ...init,
    headers,
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Supabase REST ${res.status}: ${errText.slice(0, 200)}`);
  }

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

interface WorkspaceRow {
  id: string;
  version: number;
  locale: Locale;
  blind_mode: boolean;
  selected_role_id: string;
  policy: CompanyPolicy;
  metrics: { automatedTasksCount: number; minutesSavedTotal: number };
}

interface RoleRow {
  workspace_id: string;
  id: string;
  title: string;
  title_ro: string;
  department: string;
  location: string;
  jd_text: string;
  criteria: JobRole["criteria"];
  status: JobRole["status"];
  sort_order: number;
}

interface CandidateRow {
  workspace_id: string;
  id: string;
  role_id: string;
  full_name: string;
  email: string;
  phone: string;
  location: string;
  file_name: string;
  detected_language: CandidateEvaluation["detectedLanguage"];
  raw_cv_text: string;
  years_experience: number;
  weighted_score: number;
  must_have_passed: boolean;
  status: CandidateEvaluation["status"];
  decision: CandidateEvaluation["decision"];
  decision_note: string;
  decided_by: string | null;
  decided_at: string | null;
  criterion_results: CandidateEvaluation["criterionResults"];
  interview_questions: CandidateEvaluation["interviewQuestions"];
  engine_used: CandidateEvaluation["engineUsed"];
  screened_at: string;
  sort_order: number;
}

interface InterviewerRow {
  workspace_id: string;
  id: string;
  full_name: string;
  role_title: string;
  role_title_ro: string;
  email: string;
  busy_intervals: Interviewer["busyIntervals"];
  sort_order: number;
}

interface InterviewRow {
  workspace_id: string;
  id: string;
  candidate_id: string;
  role_id: string;
  interviewer_ids: string[];
  start_iso: string;
  end_iso: string;
  duration_minutes: 45 | 60;
  meeting_link: string;
  scorecard_notes: string;
  ratings: Record<string, number>;
  recommendation: ScheduledInterview["recommendation"];
  status: ScheduledInterview["status"];
  created_at: string;
}

interface AuditRow {
  workspace_id: string;
  id: string;
  timestamp: string;
  actor: AuditEvent["actor"];
  actor_name: string;
  workflow: AuditEvent["workflow"];
  summary_en: string;
  summary_ro: string;
  minutes_saved: number;
}

interface OutboxRow {
  workspace_id: string;
  id: string;
  timestamp: string;
  channel: OutboxMessage["channel"];
  recipient: string;
  subject: string;
  subject_ro: string | null;
  body_preview: string;
  body_preview_ro: string | null;
  payload_json: Record<string, unknown>;
  delivery_status: OutboxMessage["deliveryStatus"];
  workflow: OutboxMessage["workflow"];
}

export async function saveWorkspaceToSupabase(
  rawWorkspaceId: string,
  state: HiringState
): Promise<void> {
  const workspaceId = sanitizeWorkspaceId(rawWorkspaceId);
  const parsed = HiringStateSchema.parse(state);

  await sbFetch("hirescore_workspaces?on_conflict=id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({
      id: workspaceId,
      version: parsed.version,
      locale: parsed.locale,
      blind_mode: parsed.blindMode,
      selected_role_id: parsed.selectedRoleId,
      policy: parsed.policy,
      metrics: parsed.metrics,
      updated_at: new Date().toISOString(),
    }),
  });

  // Replace child collections cleanly for the workspace
  const encodedWs = encodeURIComponent(workspaceId);
  await Promise.all([
    sbFetch(`hirescore_roles?workspace_id=eq.${encodedWs}`, { method: "DELETE" }),
    sbFetch(`hirescore_candidates?workspace_id=eq.${encodedWs}`, { method: "DELETE" }),
    sbFetch(`hirescore_interviewers?workspace_id=eq.${encodedWs}`, { method: "DELETE" }),
    sbFetch(`hirescore_interviews?workspace_id=eq.${encodedWs}`, { method: "DELETE" }),
    sbFetch(`hirescore_audit_log?workspace_id=eq.${encodedWs}`, { method: "DELETE" }),
    sbFetch(`hirescore_outbox?workspace_id=eq.${encodedWs}`, { method: "DELETE" }),
  ]);

  if (parsed.roles.length > 0) {
    await sbFetch("hirescore_roles", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify(
        parsed.roles.map((r, idx) => ({
          workspace_id: workspaceId,
          id: r.id,
          title: r.title,
          title_ro: r.titleRo,
          department: r.department,
          location: r.location,
          jd_text: r.jdText,
          criteria: r.criteria,
          status: r.status,
          sort_order: idx,
        }))
      ),
    });
  }

  if (parsed.candidates.length > 0) {
    await sbFetch("hirescore_candidates", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify(
        parsed.candidates.map((c, idx) => ({
          workspace_id: workspaceId,
          id: c.id,
          role_id: c.roleId,
          full_name: c.fullName,
          email: c.email,
          phone: c.phone,
          location: c.location,
          file_name: c.fileName,
          detected_language: c.detectedLanguage,
          raw_cv_text: c.rawCvText,
          years_experience: c.yearsExperience,
          weighted_score: c.weightedScore,
          must_have_passed: c.mustHavePassed,
          status: c.status,
          decision: c.decision,
          decision_note: c.decisionNote,
          decided_by: c.decidedBy,
          decided_at: c.decidedAt,
          criterion_results: c.criterionResults,
          interview_questions: c.interviewQuestions,
          engine_used: c.engineUsed,
          screened_at: c.screenedAt,
          sort_order: idx,
        }))
      ),
    });
  }

  if (parsed.interviewers.length > 0) {
    await sbFetch("hirescore_interviewers", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify(
        parsed.interviewers.map((m, idx) => ({
          workspace_id: workspaceId,
          id: m.id,
          full_name: m.fullName,
          role_title: m.roleTitle,
          role_title_ro: m.roleTitleRo,
          email: m.email,
          busy_intervals: m.busyIntervals,
          sort_order: idx,
        }))
      ),
    });
  }

  if (parsed.scheduledInterviews.length > 0) {
    await sbFetch("hirescore_interviews", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify(
        parsed.scheduledInterviews.map((s) => ({
          workspace_id: workspaceId,
          id: s.id,
          candidate_id: s.candidateId,
          role_id: s.roleId,
          interviewer_ids: s.interviewerIds,
          start_iso: s.startIso,
          end_iso: s.endIso,
          duration_minutes: s.durationMinutes,
          meeting_link: s.meetingLink,
          scorecard_notes: s.scorecardNotes,
          ratings: s.ratings,
          recommendation: s.recommendation,
          status: s.status,
          created_at: s.createdAt,
        }))
      ),
    });
  }

  if (parsed.auditLog.length > 0) {
    await sbFetch("hirescore_audit_log", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify(
        parsed.auditLog.slice(0, 60).map((a) => ({
          workspace_id: workspaceId,
          id: a.id,
          timestamp: a.timestamp,
          actor: a.actor,
          actor_name: a.actorName,
          workflow: a.workflow,
          summary_en: a.summaryEn,
          summary_ro: a.summaryRo,
          minutes_saved: a.minutesSaved,
        }))
      ),
    });
  }

  if (parsed.outbox.length > 0) {
    await sbFetch("hirescore_outbox", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify(
        parsed.outbox.slice(0, 60).map((o) => ({
          workspace_id: workspaceId,
          id: o.id,
          timestamp: o.timestamp,
          channel: o.channel,
          recipient: o.recipient,
          subject: o.subject,
          subject_ro: o.subjectRo ?? null,
          body_preview: o.bodyPreview,
          body_preview_ro: o.bodyPreviewRo ?? null,
          payload_json: o.payloadJson,
          delivery_status: o.deliveryStatus,
          workflow: o.workflow,
        }))
      ),
    });
  }
}

export async function loadWorkspaceFromSupabase(
  rawWorkspaceId: string
): Promise<HiringState> {
  const workspaceId = sanitizeWorkspaceId(rawWorkspaceId);
  const encodedWs = encodeURIComponent(workspaceId);

  const workspaces = await sbFetch<WorkspaceRow[]>(
    `hirescore_workspaces?id=eq.${encodedWs}&select=*`
  );

  if (!workspaces || workspaces.length === 0) {
    const seed = createSeedState();
    await saveWorkspaceToSupabase(workspaceId, seed);
    return seed;
  }

  const ws = workspaces[0];
  const [roles, candidates, interviewers, interviews, auditRows, outboxRows] =
    await Promise.all([
      sbFetch<RoleRow[]>(
        `hirescore_roles?workspace_id=eq.${encodedWs}&order=sort_order.asc`
      ),
      sbFetch<CandidateRow[]>(
        `hirescore_candidates?workspace_id=eq.${encodedWs}&order=sort_order.asc`
      ),
      sbFetch<InterviewerRow[]>(
        `hirescore_interviewers?workspace_id=eq.${encodedWs}&order=sort_order.asc`
      ),
      sbFetch<InterviewRow[]>(
        `hirescore_interviews?workspace_id=eq.${encodedWs}&order=created_at.desc`
      ),
      sbFetch<AuditRow[]>(
        `hirescore_audit_log?workspace_id=eq.${encodedWs}&order=timestamp.desc`
      ),
      sbFetch<OutboxRow[]>(
        `hirescore_outbox?workspace_id=eq.${encodedWs}&order=timestamp.desc`
      ),
    ]);

  const mappedRoles: JobRole[] = roles.map((r) => ({
    id: r.id,
    title: r.title,
    titleRo: r.title_ro,
    department: r.department,
    location: r.location,
    jdText: r.jd_text,
    criteria: r.criteria ?? [],
    status: r.status,
  }));

  if (mappedRoles.length === 0) {
    const seed = createSeedState();
    await saveWorkspaceToSupabase(workspaceId, seed);
    return seed;
  }

  const candidateState: HiringState = {
    version: ws.version ?? 1,
    locale: ws.locale ?? "en",
    blindMode: Boolean(ws.blind_mode),
    selectedRoleId: ws.selected_role_id || mappedRoles[0].id,
    roles: mappedRoles,
    candidates: candidates.map((c) => ({
      id: c.id,
      roleId: c.role_id,
      fullName: c.full_name,
      email: c.email,
      phone: c.phone,
      location: c.location,
      fileName: c.file_name,
      detectedLanguage: c.detected_language,
      rawCvText: c.raw_cv_text,
      yearsExperience: Number(c.years_experience),
      weightedScore: Number(c.weighted_score),
      mustHavePassed: Boolean(c.must_have_passed),
      status: c.status,
      decision: c.decision,
      decisionNote: c.decision_note,
      decidedBy: c.decided_by,
      decidedAt: c.decided_at,
      criterionResults: c.criterion_results ?? [],
      interviewQuestions: c.interview_questions ?? [],
      engineUsed: c.engine_used,
      screenedAt: c.screened_at,
    })),
    interviewers: interviewers.map((m) => ({
      id: m.id,
      fullName: m.full_name,
      roleTitle: m.role_title,
      roleTitleRo: m.role_title_ro,
      email: m.email,
      busyIntervals: m.busy_intervals ?? [],
    })),
    scheduledInterviews: interviews.map((s) => ({
      id: s.id,
      candidateId: s.candidate_id,
      roleId: s.role_id,
      interviewerIds: s.interviewer_ids ?? [],
      startIso: s.start_iso,
      endIso: s.end_iso,
      durationMinutes: s.duration_minutes,
      meetingLink: s.meeting_link,
      scorecardNotes: s.scorecard_notes,
      ratings: s.ratings ?? {},
      recommendation: s.recommendation,
      status: s.status,
      createdAt: s.created_at,
    })),
    auditLog: auditRows.map((a) => ({
      id: a.id,
      timestamp: a.timestamp,
      actor: a.actor,
      actorName: a.actor_name,
      workflow: a.workflow,
      summaryEn: a.summary_en,
      summaryRo: a.summary_ro,
      minutesSaved: a.minutes_saved,
    })),
    outbox: outboxRows.map((o) => ({
      id: o.id,
      timestamp: o.timestamp,
      channel: o.channel,
      recipient: o.recipient,
      subject: o.subject,
      subjectRo: o.subject_ro ?? undefined,
      bodyPreview: o.body_preview,
      bodyPreviewRo: o.body_preview_ro ?? undefined,
      payloadJson: o.payload_json ?? {},
      deliveryStatus: o.delivery_status,
      workflow: o.workflow,
    })),
    policy: ws.policy,
    metrics: ws.metrics,
  };

  return HiringStateSchema.parse(candidateState);
}

export async function resetWorkspaceInSupabase(
  rawWorkspaceId: string
): Promise<HiringState> {
  const seed = createSeedState();
  await saveWorkspaceToSupabase(rawWorkspaceId, seed);
  return seed;
}
