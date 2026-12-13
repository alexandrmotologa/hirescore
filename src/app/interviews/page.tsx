"use client";

import { useMemo, useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { HitlBadge } from "@/components/shared/HitlBadge";
import { PrintableDoc } from "@/components/shared/PrintableDoc";
import { getDefaultStartDateIso } from "@/lib/data/seed";
import {
  getCandidateDisplayName,
  isCandidateMasked,
  maskBlindText,
} from "@/lib/domain/blind";
import {
  buildHrAutopilotHandoffPayload,
  formatHrAutopilotOnboardingBrief,
  HR_AUTOPILOT_ONBOARDING_URL,
} from "@/lib/domain/handoff";
import {
  AvailableInterviewSlot,
  buildInterviewIcs,
  findConflictFreeSlots,
} from "@/lib/domain/scheduler";
import { formatRecommendation } from "@/lib/i18n/labels";
import { Dictionary } from "@/lib/i18n";
import { useHiringStore } from "@/lib/storage/store";
import {
  CandidateEvaluation,
  JobRole,
  ScheduledInterview,
} from "@/lib/storage/types";
import { downloadTextFile } from "@/lib/utils/download";

function ScorecardEditor({
  activeInterview,
  interviewCandidate,
  displayCandidateName,
  isMasked,
  interviewRole,
  t,
  onSaveScorecard,
}: {
  activeInterview: ScheduledInterview | null;
  interviewCandidate: CandidateEvaluation | null;
  displayCandidateName: string;
  isMasked: boolean;
  interviewRole: JobRole;
  t: Dictionary;
  onSaveScorecard: (
    interviewId: string,
    updates: {
      scorecardNotes: string;
      ratings: Record<string, number>;
      recommendation: ScheduledInterview["recommendation"];
      status: ScheduledInterview["status"];
    }
  ) => void;
}) {
  const [notesDraft, setNotesDraft] = useState<string>(
    activeInterview?.scorecardNotes ?? ""
  );
  const [ratingsDraft, setRatingsDraft] = useState<Record<string, number>>(
    activeInterview?.ratings ?? {}
  );
  const [recDraft, setRecDraft] = useState<ScheduledInterview["recommendation"]>(
    activeInterview?.recommendation ?? "pending"
  );

  const scorecardPlain = [
    `${t.interviews.scorecardTitle}`,
    `Candidate: ${displayCandidateName || "N/A"}`,
    `Role: ${interviewRole.title}`,
    `Weighted CV Score: ${interviewCandidate?.weightedScore ?? 0}/100`,
    `Recommendation: ${formatRecommendation(recDraft)}`,
    "",
    "Criteria & Ratings:",
    ...interviewRole.criteria.map((c) => {
      const ev = interviewCandidate?.criterionResults.find(
        (r) => r.criterionId === c.id
      );
      const quoteText =
        ev?.evidenceQuote && interviewCandidate && isMasked
          ? maskBlindText(ev.evidenceQuote, interviewCandidate)
          : ev?.evidenceQuote;
      return `- ${c.label} (Rating: ${ratingsDraft[c.id] ?? "-"}/5) | CV Quote: ${quoteText ?? "N/A"}`;
    }),
    "",
    "Gap-Targeted Questions:",
    ...(interviewCandidate?.interviewQuestions ?? []).map(
      (q, i) => `${i + 1}. ${q.questionEn}`
    ),
    "",
    `Notes:\n${notesDraft || "-"}`,
  ].join("\n");

  const scorecardMarkdown = [
    `# ${t.interviews.scorecardTitle}`,
    `- **Candidate:** ${displayCandidateName || "N/A"}`,
    `- **Role:** ${interviewRole.title}`,
    `- **Weighted CV Score:** ${interviewCandidate?.weightedScore ?? 0}/100`,
    `- **Recommendation:** ${formatRecommendation(recDraft)}`,
    "",
    "## Criteria & Ratings",
    ...interviewRole.criteria.map((c) => {
      const ev = interviewCandidate?.criterionResults.find(
        (r) => r.criterionId === c.id
      );
      const quoteText =
        ev?.evidenceQuote && interviewCandidate && isMasked
          ? maskBlindText(ev.evidenceQuote, interviewCandidate)
          : ev?.evidenceQuote;
      return `- **${c.label}** (${ratingsDraft[c.id] ?? "-"}/5): ${quoteText ? `"${quoteText}"` : "_Missing in CV_"}`;
    }),
    "",
    "## Gap-Targeted Questions",
    ...(interviewCandidate?.interviewQuestions ?? []).map(
      (q, i) => `${i + 1}. ${q.questionEn}`
    ),
    "",
    `## Interviewer Observations\n${notesDraft || "_No notes recorded yet._"}`,
  ].join("\n");

  function handleSave() {
    if (!activeInterview) return;
    onSaveScorecard(activeInterview.id, {
      scorecardNotes: notesDraft,
      ratings: ratingsDraft,
      recommendation: recDraft,
      status: recDraft === "pending" ? "scheduled" : "completed",
    });
  }

  return (
    <PrintableDoc
      title={t.interviews.scorecardTitle}
      fileBaseName={`scorecard-${(displayCandidateName || "candidate").replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase()}`}
      plainText={scorecardPlain}
      markdownText={scorecardMarkdown}
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              {t.interviews.scorecardTitle}
            </h2>
            <p className="mt-1 text-sm text-slate-700">
              {displayCandidateName || "Candidate"} · {interviewRole.title}
            </p>
          </div>
          <div className="text-right font-mono text-xs text-slate-600 tabular-nums">
            <p>
              {t.common.scoreOutOf100}:{" "}
              <strong>{interviewCandidate?.weightedScore ?? 0}/100</strong>
            </p>
            {activeInterview && (
              <p className="mt-1 inline-flex items-center gap-1">
                <CalendarClock className="h-3.5 w-3.5" strokeWidth={1.75} />
                {activeInterview.startIso.slice(0, 16).replace("T", " ")} UTC
              </p>
            )}
          </div>
        </div>

        <div className="space-y-2.5">
          {interviewRole.criteria.map((criterion) => {
            const ev = interviewCandidate?.criterionResults.find(
              (r) => r.criterionId === criterion.id
            );
            const currentRating = ratingsDraft[criterion.id] ?? 0;
            const quoteText =
              ev?.evidenceQuote && interviewCandidate && isMasked
                ? maskBlindText(ev.evidenceQuote, interviewCandidate)
                : ev?.evidenceQuote;

            return (
              <div
                key={criterion.id}
                className="rounded-lg border border-slate-200 p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    {criterion.label}
                  </span>
                  <div className="no-print flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((score) => (
                      <button
                        key={score}
                        type="button"
                        onClick={() =>
                          setRatingsDraft((prev) => ({
                            ...prev,
                            [criterion.id]: score,
                          }))
                        }
                        className={`no-wrap-control h-7 w-7 rounded border font-mono text-xs font-semibold transition cursor-pointer ${
                          currentRating === score
                            ? "border-[#0369A1] bg-[#0369A1] text-white"
                            : "border-slate-400 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {score}
                        <span className="sr-only"> / 5 {criterion.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  {quoteText ? `"${quoteText}"` : t.screening.noQuoteFound}
                </p>
              </div>
            );
          })}
        </div>

        {interviewCandidate && interviewCandidate.interviewQuestions.length > 0 && (
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              {t.screening.interviewQuestionsTitle}
            </h3>
            <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-slate-800">
              {interviewCandidate.interviewQuestions.map((q) => (
                <li key={q.id}>{q.questionEn}</li>
              ))}
            </ol>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label
              htmlFor="scorecard-notes"
              className="block text-xs font-semibold text-slate-700"
            >
              {t.interviews.scorecardNotesLabel}
            </label>
            <textarea
              id="scorecard-notes"
              rows={3}
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              placeholder={t.interviews.scorecardNotesPlaceholder}
              className="mt-1 w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0369A1] focus:outline-none"
            />
          </div>

          <div className="space-y-3">
            <div>
              <label
                htmlFor="scorecard-rec"
                className="block text-xs font-semibold text-slate-700"
              >
                {t.interviews.recommendationLabel}
              </label>
              <select
                id="scorecard-rec"
                value={recDraft}
                onChange={(e) =>
                  setRecDraft(
                    e.target.value as ScheduledInterview["recommendation"]
                  )
                }
                className="mt-1 w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0369A1] focus:outline-none"
              >
                <option value="pending">{formatRecommendation("pending")}</option>
                <option value="strong_hire">
                  {formatRecommendation("strong_hire")}
                </option>
                <option value="hire">{formatRecommendation("hire")}</option>
                <option value="no_hire">{formatRecommendation("no_hire")}</option>
              </select>
            </div>

            <button
              type="button"
              disabled={!activeInterview}
              onClick={handleSave}
              className="no-print no-wrap-control w-full rounded-lg bg-[#0369A1] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#075985] disabled:opacity-50 cursor-pointer"
            >
              {t.interviews.saveScorecardBtn}
            </button>
          </div>
        </div>
      </div>
    </PrintableDoc>
  );
}

export default function InterviewsPage() {
  const {
    state,
    t,
    pushToast,
    scheduleInterview,
    updateInterviewScorecard,
  } = useHiringStore();

  const activeRole =
    state.roles.find((r) => r.id === state.selectedRoleId) ?? state.roles[0];

  const eligibleCandidates = useMemo(
    () =>
      state.candidates.filter(
        (c) => c.roleId === activeRole.id && c.decision !== "reject"
      ),
    [state.candidates, activeRole.id]
  );

  const [selectedCandidateId, setSelectedCandidateId] = useState<string>(
    eligibleCandidates.find((c) => c.decision === "shortlist")?.id ??
      eligibleCandidates[0]?.id ??
      ""
  );
  const [selectedInterviewerIds, setSelectedInterviewerIds] = useState<string[]>(
    state.interviewers.slice(0, 2).map((i) => i.id)
  );
  const [durationMinutes, setDurationMinutes] = useState<45 | 60>(
    state.policy.defaultInterviewDuration
  );
  const [startDateIso, setStartDateIso] = useState<string>(() =>
    getDefaultStartDateIso()
  );
  const [businessWindow, setBusinessWindow] = useState<number>(10);
  const [meetingLink, setMeetingLink] = useState<string>(
    "https://meet.jit.si/hirescore-panel"
  );

  const [selectedInterviewId, setSelectedInterviewId] = useState<string>(
    state.scheduledInterviews[0]?.id ?? ""
  );

  const activeCandidate =
    eligibleCandidates.find((c) => c.id === selectedCandidateId) ??
    eligibleCandidates[0] ??
    null;

  const slotResult = useMemo(
    () =>
      findConflictFreeSlots({
        interviewers: state.interviewers,
        selectedInterviewerIds,
        existingInterviews: state.scheduledInterviews,
        candidateId: activeCandidate?.id,
        startDateIso,
        durationMinutes,
        businessDaysWindow: businessWindow,
        limit: 3,
      }),
    [
      state.interviewers,
      selectedInterviewerIds,
      state.scheduledInterviews,
      activeCandidate?.id,
      startDateIso,
      durationMinutes,
      businessWindow,
    ]
  );

  const activeInterview =
    state.scheduledInterviews.find((s) => s.id === selectedInterviewId) ??
    state.scheduledInterviews[0] ??
    null;

  const interviewCandidate = activeInterview
    ? state.candidates.find((c) => c.id === activeInterview.candidateId) ?? null
    : activeCandidate;
  const interviewRole = activeInterview
    ? state.roles.find((r) => r.id === activeInterview.roleId) ?? activeRole
    : activeRole;

  function resolveCandidateLabel(cand: CandidateEvaluation | null): string {
    if (!cand) return "Candidate";
    const roleList = state.candidates.filter((c) => c.roleId === cand.roleId);
    const idx = Math.max(
      0,
      roleList.findIndex((c) => c.id === cand.id)
    );
    return getCandidateDisplayName(cand, idx, state.blindMode);
  }

  function toggleInterviewer(id: string) {
    setSelectedInterviewerIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function handleConfirmSlot(slot: AvailableInterviewSlot) {
    if (!activeCandidate) return;
    const trimmedLink = meetingLink.trim();
    if (trimmedLink) {
      try {
        const parsed = new URL(trimmedLink);
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
          pushToast("error", t.interviews.invalidMeetingLinkError);
          return;
        }
      } catch {
        pushToast("error", t.interviews.invalidMeetingLinkError);
        return;
      }
    }

    const created = scheduleInterview({
      candidateId: activeCandidate.id,
      roleId: activeRole.id,
      interviewerIds: selectedInterviewerIds,
      startIso: slot.startIso,
      endIso: slot.endIso,
      durationMinutes: slot.durationMinutes,
      meetingLink: trimmedLink,
    });
    setSelectedInterviewId(created.id);
    pushToast("success", t.interviews.slotConfirmedToast);
  }

  function handleDownloadIcs(interview: ScheduledInterview) {
    const cand = state.candidates.find((c) => c.id === interview.candidateId) ?? null;
    const role = state.roles.find((r) => r.id === interview.roleId);
    const panel = state.interviewers.filter((i) =>
      interview.interviewerIds.includes(i.id)
    );
    const masked = cand ? isCandidateMasked(cand, state.blindMode) : false;
    const displayName = resolveCandidateLabel(cand);

    const questionsText = (cand?.interviewQuestions ?? [])
      .map((q, idx) => `${idx + 1}. ${q.questionEn}`)
      .join("\n");

    const ics = buildInterviewIcs({
      uid: interview.id,
      summary: `Technical Interview - ${displayName} (${role?.title ?? ""})`,
      description: `Role: ${role?.title ?? ""}\nMeeting: ${interview.meetingLink}\n\nQuestions:\n${questionsText}`,
      startIso: interview.startIso,
      endIso: interview.endIso,
      location: interview.meetingLink || "Video Conference",
      attendees: [
        ...panel.map((p) => ({ name: p.fullName, email: p.email })),
        ...(!masked && cand?.email
          ? [{ name: cand.fullName, email: cand.email }]
          : []),
      ],
    });

    downloadTextFile(
      `interview-${displayName.replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase()}.ics`,
      ics,
      "text/calendar;charset=utf-8"
    );
    pushToast("success", t.interviews.icsDownloadedToast);
  }

  const scorecardDisplayName = resolveCandidateLabel(interviewCandidate);
  const scorecardMasked = interviewCandidate
    ? isCandidateMasked(interviewCandidate, state.blindMode)
    : false;

  const canHandoffToAutopilot = Boolean(
    interviewCandidate &&
      (activeInterview?.candidateId === interviewCandidate.id ||
        interviewCandidate.decision === "shortlist" ||
        interviewCandidate.status === "INTERVIEW_SCHEDULED")
  );

  function handleExportHandoffJson() {
    if (!interviewCandidate) return;
    const payload = buildHrAutopilotHandoffPayload({
      candidate: interviewCandidate,
      displayName: scorecardDisplayName,
      isMasked: scorecardMasked,
      role: interviewRole,
      scheduledInterview:
        activeInterview?.candidateId === interviewCandidate.id
          ? activeInterview
          : null,
      interviewers: state.interviewers,
    });
    const slug = scorecardDisplayName
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .toLowerCase();
    downloadTextFile(
      `hr-autopilot-handoff-${slug}.json`,
      `${JSON.stringify(payload, null, 2)}\n`,
      "application/json;charset=utf-8"
    );
    pushToast("success", t.interviews.handoffJsonToast);
  }

  async function handleCopyOnboardingBrief() {
    if (!interviewCandidate) return;
    const payload = buildHrAutopilotHandoffPayload({
      candidate: interviewCandidate,
      displayName: scorecardDisplayName,
      isMasked: scorecardMasked,
      role: interviewRole,
      scheduledInterview:
        activeInterview?.candidateId === interviewCandidate.id
          ? activeInterview
          : null,
      interviewers: state.interviewers,
    });
    const brief = formatHrAutopilotOnboardingBrief(payload);

    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(brief);
        pushToast("success", t.interviews.handoffCopiedToast);
        return;
      }
    } catch {
      // Fall back to file download when clipboard permission is unavailable
    }

    const slug = scorecardDisplayName
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .toLowerCase();
    downloadTextFile(
      `hr-autopilot-brief-${slug}.txt`,
      `${brief}\n`,
      "text/plain;charset=utf-8"
    );
    pushToast("info", t.interviews.handoffBriefDownloadedToast);
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="no-print flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {t.interviews.title}
            </h1>
            <p className="mt-1 max-w-3xl text-sm text-slate-600">
              {t.interviews.subtitle}
            </p>
          </div>
          <HitlBadge kind="human" label={t.common.humanGateLabel} />
        </div>

        {/* Conflict-Free Slot Finder */}
        <section className="no-print rounded-xl border border-slate-200 bg-white p-5">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-4">
              <div>
                <label
                  htmlFor="slot-candidate"
                  className="block text-xs font-semibold text-slate-700"
                >
                  {t.interviews.selectCandidateLabel}
                </label>
                <select
                  id="slot-candidate"
                  value={activeCandidate?.id ?? ""}
                  onChange={(e) => setSelectedCandidateId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0369A1] focus:outline-none"
                >
                  {eligibleCandidates.map((cand) => (
                    <option key={cand.id} value={cand.id}>
                      {resolveCandidateLabel(cand)} ({cand.weightedScore.toFixed(1)}/100)
                    </option>
                  ))}
                </select>
                {eligibleCandidates.length === 0 && (
                  <p className="mt-1 text-xs text-amber-800">
                    {t.interviews.noShortlistedHint}
                  </p>
                )}
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700">
                  {t.interviews.selectPanelLabel}
                </p>
                <div className="mt-1.5 space-y-2">
                  {state.interviewers.map((member) => {
                    const checked = selectedInterviewerIds.includes(member.id);
                    return (
                      <label
                        key={member.id}
                        className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm cursor-pointer hover:border-sky-300"
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleInterviewer(member.id)}
                            className="h-4 w-4 accent-[#0369A1]"
                          />
                          <div>
                            <p className="font-medium text-slate-900">
                              {member.fullName}
                            </p>
                            <p className="text-xs text-slate-600">
                              {member.roleTitle}
                            </p>
                          </div>
                        </div>
                        <span className="no-wrap-control font-mono text-[11px] text-slate-600">
                          {member.busyIntervals.length} busy
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="slot-start-date"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    {t.interviews.startDateLabel}
                  </label>
                  <input
                    id="slot-start-date"
                    type="date"
                    value={startDateIso}
                    onChange={(e) => setStartDateIso(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-500 bg-white px-3 py-1.5 text-sm text-slate-900 tabular-nums focus:border-[#0369A1] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="slot-duration"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    {t.interviews.durationLabel}
                  </label>
                  <select
                    id="slot-duration"
                    value={durationMinutes}
                    onChange={(e) =>
                      setDurationMinutes(Number(e.target.value) === 45 ? 45 : 60)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-500 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#0369A1] focus:outline-none"
                  >
                    <option value={45}>45 min</option>
                    <option value={60}>60 min</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="slot-meeting-link"
                  className="block text-xs font-semibold text-slate-700"
                >
                  {t.interviews.meetingLinkLabel}
                </label>
                <input
                  id="slot-meeting-link"
                  type="url"
                  value={meetingLink}
                  onChange={(e) => setMeetingLink(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-500 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#0369A1] focus:outline-none"
                />
              </div>
            </div>

            {/* Slot Suggestions */}
            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  {t.interviews.suggestedSlotsTitle}
                </h2>
                {businessWindow < 20 && (
                  <button
                    type="button"
                    onClick={() => setBusinessWindow(20)}
                    className="no-wrap-control rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    {t.interviews.expandWindowBtn}
                  </button>
                )}
              </div>

              {slotResult.slots.length === 0 ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
                  <p className="text-sm font-semibold text-amber-950">
                    {t.interviews.noSlotsTitle}
                  </p>
                  <p className="mt-1 text-xs text-amber-900">
                    {t.interviews.noSlotsHint}
                  </p>
                  {slotResult.bottleneckInterviewerName && (
                    <p className="mt-2 text-xs font-medium text-amber-950">
                      {t.interviews.bottleneckLabel}:{" "}
                      {slotResult.bottleneckInterviewerName}
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {slotResult.slots.map((slot) => (
                    <div
                      key={slot.startIso}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
                    >
                      <div>
                        <p className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                          {slot.dateIso} · {slot.startIso.slice(11, 16)} -{" "}
                          {slot.endIso.slice(11, 16)} UTC
                        </p>
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
                          <Users className="h-3.5 w-3.5" strokeWidth={1.75} />
                          {slot.interviewersAvailable.join(", ")} ({slot.durationMinutes} min)
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={!activeCandidate || selectedInterviewerIds.length === 0}
                        onClick={() => handleConfirmSlot(slot)}
                        className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg bg-[#0369A1] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#075985] disabled:opacity-50 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        {t.interviews.confirmSlotBtn}
                        <span className="sr-only">
                          {" "}
                          {slot.dateIso} {slot.startIso.slice(11, 16)}
                        </span>
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {slotResult.excludedHolidays.length > 0 && (
                <p className="text-xs text-slate-600">
                  {t.interviews.excludedHolidaysLabel}:{" "}
                  {slotResult.excludedHolidays
                    .map((h) => `${h.date} (${h.nameEn})`)
                    .join(", ")}
                </p>
              )}

              {/* Scheduled List */}
              {state.scheduledInterviews.length > 0 && (
                <div className="border-t border-slate-200 pt-4">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {t.interviews.scheduledListTitle}
                  </h3>
                  <div className="mt-2.5 space-y-2">
                    {state.scheduledInterviews.map((sched) => {
                      const cand =
                        state.candidates.find((c) => c.id === sched.candidateId) ??
                        null;
                      const active = activeInterview?.id === sched.id;
                      return (
                        <article
                          key={sched.id}
                          className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 ${
                            active
                              ? "border-[#0369A1] bg-sky-50/50"
                              : "border-slate-200 bg-white"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {resolveCandidateLabel(cand)}
                            </p>
                            <p className="font-mono text-xs text-slate-600 tabular-nums">
                              {sched.startIso.slice(0, 16).replace("T", " ")} UTC ·{" "}
                              {sched.durationMinutes} min
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              aria-pressed={active}
                              onClick={() => setSelectedInterviewId(sched.id)}
                              className={`no-wrap-control rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                                active
                                  ? "border-[#0369A1] bg-[#0369A1] text-white"
                                  : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                              }`}
                            >
                              {active
                                ? t.interviews.activeScorecardBtn
                                : t.interviews.openScorecardBtn}
                              <span className="sr-only">
                                {" "}
                                {resolveCandidateLabel(cand)}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDownloadIcs(sched)}
                              className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
                            >
                              <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                              {t.common.downloadIcs}
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        <ScorecardEditor
          key={activeInterview?.id ?? activeCandidate?.id ?? "none"}
          activeInterview={activeInterview}
          interviewCandidate={interviewCandidate}
          displayCandidateName={scorecardDisplayName}
          isMasked={scorecardMasked}
          interviewRole={interviewRole}
          t={t}
          onSaveScorecard={(id, updates) => {
            updateInterviewScorecard(id, updates);
            pushToast("success", t.interviews.scorecardSavedToast);
          }}
        />

        {canHandoffToAutopilot && (
          <section className="no-print rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {t.interviews.handoffTitle}
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  {t.interviews.handoffSubtitle}
                </p>
                {scorecardMasked && (
                  <p className="mt-1.5 text-xs font-medium text-amber-800">
                    {t.interviews.handoffMaskedHint}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportHandoffJson}
                  className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 cursor-pointer"
                >
                  <FileJson className="h-4 w-4 text-[#0369A1]" strokeWidth={1.75} />
                  {t.interviews.exportHandoffJsonBtn}
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopyOnboardingBrief()}
                  className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg bg-[#0369A1] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#075985] cursor-pointer"
                >
                  <Copy className="h-4 w-4" strokeWidth={1.75} />
                  {t.interviews.copyOnboardingBriefBtn}
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
              <span>
                Target intake fields: Candidate, Email, Target Role, Department, Summary
              </span>
              <a
                href={HR_AUTOPILOT_ONBOARDING_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="no-wrap-control inline-flex items-center gap-1 font-medium text-[#0369A1] hover:underline"
              >
                {t.interviews.openHrAutopilotLink}
                <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.75} />
              </a>
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}
