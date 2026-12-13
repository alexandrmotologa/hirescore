"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  EyeOff,
  FileText,
  HelpCircle,
  PauseCircle,
  Sparkles,
  Upload,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ActionLoader } from "@/components/shared/ActionLoader";
import { HitlBadge } from "@/components/shared/HitlBadge";
import { SAMPLE_CV_FIXTURES } from "@/lib/data/seed";
import {
  getCandidateDisplayName,
  isCandidateMasked,
  maskBlindText,
} from "@/lib/domain/blind";
import {
  meetsPassThreshold,
  sortCandidatesLeaderboard,
} from "@/lib/domain/rubric";
import {
  formatCandidateStatus,
  formatCriterionCategory,
  formatEngineLabel,
  formatEvidenceTier,
  formatVerificationStatus,
} from "@/lib/i18n/labels";
import { useHiringStore } from "@/lib/storage/store";
import {
  AiEngineUsed,
  AiNoticeReason,
  CandidateEvaluation,
  CriterionEvidence,
} from "@/lib/storage/types";

function HighlightedCvText({
  text,
  activeCriterion,
  masked,
  candidate,
}: {
  text: string;
  activeCriterion: CriterionEvidence | null;
  masked: boolean;
  candidate: CandidateEvaluation;
}) {
  const markRef = useRef<HTMLElement>(null);

  useEffect(() => {
    markRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [activeCriterion?.criterionId, candidate.id]);

  const hasSpan =
    activeCriterion &&
    activeCriterion.matchStart !== null &&
    activeCriterion.matchEnd !== null &&
    activeCriterion.matchEnd > activeCriterion.matchStart;

  if (hasSpan) {
    const rawBefore = text.slice(0, activeCriterion.matchStart!);
    const rawHit = text.slice(
      activeCriterion.matchStart!,
      activeCriterion.matchEnd!
    );
    const rawAfter = text.slice(activeCriterion.matchEnd!);

    const before = masked ? maskBlindText(rawBefore, candidate) : rawBefore;
    const hit = masked ? maskBlindText(rawHit, candidate) : rawHit;
    const after = masked ? maskBlindText(rawAfter, candidate) : rawAfter;

    return (
      <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-slate-800">
        {before}
        <mark
          ref={markRef}
          className="rounded bg-amber-200 px-1 py-0.5 text-slate-950 font-semibold"
        >
          {hit}
        </mark>
        {after}
      </pre>
    );
  }

  return (
    <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-slate-800">
      {masked ? maskBlindText(text, candidate) : text}
    </pre>
  );
}

export default function ScreeningPage() {
  const {
    state,
    t,
    pushToast,
    addCandidateEvaluation,
    decideCandidate,
  } = useHiringStore();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeRole =
    state.roles.find((r) => r.id === state.selectedRoleId) ?? state.roles[0];

  const roleCandidates = useMemo(
    () =>
      sortCandidatesLeaderboard(
        state.candidates.filter((c) => c.roleId === activeRole.id)
      ),
    [state.candidates, activeRole.id]
  );

  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(
    null
  );
  const [activeCriterionId, setActiveCriterionId] = useState<string | null>(null);
  const [pastedCvText, setPastedCvText] = useState("");
  const [pastedName, setPastedName] = useState("");
  const [decisionNote, setDecisionNote] = useState("");
  const [busyMessage, setBusyMessage] = useState<string | null>(null);

  const selectedCandidate =
    roleCandidates.find((c) => c.id === selectedCandidateId) ??
    roleCandidates[0] ??
    null;

  const activeCriterion =
    selectedCandidate?.criterionResults.find(
      (cr) => cr.criterionId === activeCriterionId
    ) ??
    selectedCandidate?.criterionResults.find((cr) => cr.evidenceQuote !== null) ??
    null;

  function notifyScoringEngine(
    engineUsed: AiEngineUsed,
    noticeReason: AiNoticeReason
  ) {
    if (noticeReason === "rate_limited") {
      pushToast("warning", t.common.rateLimitNotice);
    } else if (noticeReason === "provider_error") {
      pushToast("warning", t.common.providerErrorNotice);
    } else if (engineUsed !== "deterministic-fallback") {
      pushToast("info", t.common.liveAiNotice);
    }
  }

  async function scoreRawCv(params: {
    fileName: string;
    rawCvText: string;
    overrideName?: string;
    overrideEmail?: string;
  }): Promise<{ candidate: CandidateEvaluation; replacedExisting: boolean } | null> {
    const res = await fetch("/api/ai/score-candidate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        role: activeRole,
        fileName: params.fileName,
        rawCvText: params.rawCvText,
        overrideName: params.overrideName,
        overrideEmail: params.overrideEmail,
      }),
    });

    const data = (await res.json()) as {
      evaluation?: Omit<
        CandidateEvaluation,
        "id" | "decision" | "decisionNote" | "decidedBy" | "decidedAt" | "screenedAt"
      >;
      engineUsed?: AiEngineUsed;
      noticeReason?: AiNoticeReason;
      error?: string;
    };

    if (!res.ok || !data.evaluation) {
      pushToast("error", data.error || "Scoring failed");
      return null;
    }

    const added = addCandidateEvaluation(data.evaluation);
    notifyScoringEngine(
      data.engineUsed ?? "deterministic-fallback",
      data.noticeReason ?? "none"
    );
    return added;
  }

  async function handleFileUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    const batch = Array.from(files).slice(0, 10);

    try {
      for (const file of batch) {
        setBusyMessage(`${t.screening.uploadProgress} (${file.name})`);
        const fd = new FormData();
        fd.append("file", file);

        const parseRes = await fetch("/api/ai/parse-cv-file", {
          method: "POST",
          body: fd,
        });
        const parseData = (await parseRes.json()) as {
          fileName?: string;
          extractedText?: string;
          error?: string;
        };

        if (!parseRes.ok || !parseData.extractedText) {
          pushToast(
            "error",
            `${file.name}: ${parseData.error || "Failed to parse CV"}`
          );
          continue;
        }

        setBusyMessage(`${t.screening.scoringProgress} (${file.name})`);
        const added = await scoreRawCv({
          fileName: parseData.fileName ?? file.name,
          rawCvText: parseData.extractedText,
        });
        if (added) {
          setSelectedCandidateId(added.candidate.id);
          pushToast(
            "success",
            `${file.name}: ${added.replacedExisting ? t.common.duplicateUpdatedNotice : t.screening.fileScoredToast}`
          );
        }
      }
    } finally {
      setBusyMessage(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  async function handleLoadSamples() {
    setBusyMessage(t.screening.scoringProgress);
    try {
      const existingNames = new Set(
        roleCandidates.map((c) => c.fileName.toLowerCase())
      );
      const roleFixtures = SAMPLE_CV_FIXTURES.filter(
        (f) => f.roleId === activeRole.id && !existingNames.has(f.fileName.toLowerCase())
      );
      const fallbackFixtures =
        roleFixtures.length > 0
          ? roleFixtures
          : SAMPLE_CV_FIXTURES.filter(
              (f) => !existingNames.has(f.fileName.toLowerCase())
            ).slice(0, 2);

      if (fallbackFixtures.length === 0) {
        pushToast("info", t.screening.samplesLoadedToast);
        return;
      }

      let lastCreated: CandidateEvaluation | null = null;
      for (const sample of fallbackFixtures) {
        const res = await scoreRawCv({
          fileName: sample.fileName,
          rawCvText: sample.rawCvText,
          overrideName: sample.fullName,
          overrideEmail: sample.email,
        });
        if (res) lastCreated = res.candidate;
      }
      if (lastCreated) {
        setSelectedCandidateId(lastCreated.id);
      }
      pushToast("success", t.screening.samplesLoadedToast);
    } finally {
      setBusyMessage(null);
    }
  }

  async function handleScorePasted(e: React.FormEvent) {
    e.preventDefault();
    const text = pastedCvText.trim();
    if (text.length < 20) return;

    setBusyMessage(t.screening.scoringProgress);
    try {
      const added = await scoreRawCv({
        fileName: `${(pastedName.trim() || "Pasted_Candidate").replace(/\s+/g, "_")}.txt`,
        rawCvText: text,
        overrideName: pastedName.trim() || undefined,
      });
      if (added) {
        setSelectedCandidateId(added.candidate.id);
        setPastedCvText("");
        setPastedName("");
        pushToast(
          "success",
          added.replacedExisting
            ? t.common.duplicateUpdatedNotice
            : t.screening.fileScoredToast
        );
      }
    } finally {
      setBusyMessage(null);
    }
  }

  function handleDecision(decision: "shortlist" | "hold" | "reject") {
    if (!selectedCandidate) return;
    decideCandidate({
      candidateId: selectedCandidate.id,
      decision,
      note: decisionNote.trim(),
      actorName: "Hiring Lead",
    });
    setDecisionNote("");
    pushToast("success", t.screening.decisionSavedToast);
  }

  const selectedMasked = selectedCandidate
    ? isCandidateMasked(selectedCandidate, state.blindMode)
    : false;
  const selectedIndex = selectedCandidate
    ? roleCandidates.findIndex((c) => c.id === selectedCandidate.id)
    : 0;
  const selectedDisplayName = selectedCandidate
    ? getCandidateDisplayName(selectedCandidate, selectedIndex, state.blindMode)
    : "";

  const threshold = state.policy.passScoreThreshold;

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {t.screening.title}
            </h1>
            <p className="mt-1 max-w-3xl text-sm text-slate-600">
              {t.screening.subtitle}
            </p>
          </div>
          <HitlBadge kind="autopilot" label={t.common.autopilotLabel} />
        </div>

        {/* Clean Multi-CV Intake Card */}
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {t.screening.intakeTitle}
              </h2>
              <p className="mt-0.5 text-sm text-slate-600">
                {t.screening.intakeSubtitle}
              </p>
            </div>
            <button
              type="button"
              disabled={busyMessage !== null}
              onClick={() => void handleLoadSamples()}
              className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-[#0369A1] transition hover:bg-sky-100 disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} />
              {t.screening.loadSamples}
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* File Dropzone */}
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void handleFileUpload(e.dataTransfer.files);
              }}
              className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-6 text-center transition hover:border-[#0369A1]"
            >
              <Upload className="h-7 w-7 text-[#0369A1]" strokeWidth={1.75} />
              <p className="mt-2 text-sm font-semibold text-slate-900">
                {t.screening.dropzoneTitle}
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-600">
                {t.screening.dropzoneHint}
              </p>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.docx,.txt,.md"
                onChange={(e) => void handleFileUpload(e.target.files)}
                className="sr-only"
                id="cv-multi-upload"
              />
              <label
                htmlFor="cv-multi-upload"
                className="no-wrap-control mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#0369A1] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#075985] cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
                PDF / DOCX / TXT
              </label>
            </div>

            {/* Clean Paste CV Form */}
            <form onSubmit={handleScorePasted} className="space-y-3">
              <div>
                <label
                  htmlFor="pasted-name"
                  className="block text-xs font-medium text-slate-700"
                >
                  {t.screening.candidateNameLabel}
                </label>
                <input
                  id="pasted-name"
                  type="text"
                  value={pastedName}
                  onChange={(e) => setPastedName(e.target.value)}
                  placeholder={t.screening.candidateNamePlaceholder}
                  className="mt-1 w-full rounded-lg border border-slate-500 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-500 focus:border-[#0369A1] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="pasted-cv"
                  className="block text-xs font-medium text-slate-700"
                >
                  {t.screening.pasteCvTitle}
                </label>
                <textarea
                  id="pasted-cv"
                  rows={4}
                  maxLength={20000}
                  value={pastedCvText}
                  onChange={(e) => setPastedCvText(e.target.value)}
                  placeholder={t.screening.pasteCvPlaceholder}
                  className="mt-1 w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-[#0369A1] focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-slate-600 tabular-nums">
                  {pastedCvText.length}/20000
                </span>
                <button
                  type="submit"
                  disabled={busyMessage !== null || pastedCvText.trim().length < 20}
                  className="no-wrap-control rounded-lg bg-[#0369A1] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#075985] disabled:opacity-50 cursor-pointer"
                >
                  {t.screening.scorePastedBtn}
                </button>
              </div>
            </form>
          </div>

          {busyMessage && (
            <div className="mt-4">
              <ActionLoader active={true} label={busyMessage} />
            </div>
          )}
        </section>

        {/* Blind Mode Active Banner */}
        {state.blindMode && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" strokeWidth={1.75} />
            <div>
              <p className="font-semibold">{t.screening.blindBannerTitle}</p>
              <p className="text-xs text-amber-900">{t.screening.blindBannerText}</p>
            </div>
          </div>
        )}

        {/* Leaderboard + Evidence Inspector */}
        {roleCandidates.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
            <FileText className="mx-auto h-8 w-8 text-slate-400" strokeWidth={1.75} />
            <h3 className="mt-3 text-base font-semibold text-slate-900">
              {t.screening.noCandidatesTitle}
            </h3>
            <p className="mt-1 text-sm text-slate-600">{t.screening.noCandidatesHint}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Leaderboard */}
            <aside className="lg:col-span-4 space-y-3">
              <h2 className="text-base font-semibold text-slate-900">
                {t.screening.leaderboardTitle} ({roleCandidates.length})
              </h2>

              <div className="space-y-2.5">
                {roleCandidates.map((cand, idx) => {
                  const active = selectedCandidate?.id === cand.id;
                  const displayName = getCandidateDisplayName(
                    cand,
                    idx,
                    state.blindMode
                  );
                  const passesThreshold = meetsPassThreshold(cand, threshold);

                  return (
                    <article
                      key={cand.id}
                      className={`w-full rounded-xl border p-4 transition ${
                        active
                          ? "border-[#0369A1] bg-sky-50/70"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-semibold text-slate-900">
                            {displayName}
                          </h3>
                          <p className="mt-0.5 truncate font-mono text-xs text-slate-600">
                            {cand.detectedLanguage.toUpperCase()} · {cand.yearsExperience}{" "}
                            {t.common.yearsShort}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="no-wrap-control rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold text-white tabular-nums">
                            {cand.weightedScore.toFixed(1)}
                          </span>
                          <button
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                              setSelectedCandidateId(cand.id);
                              setActiveCriterionId(null);
                            }}
                            className={`no-wrap-control rounded-lg border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                              active
                                ? "border-[#0369A1] bg-[#0369A1] text-white"
                                : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                            }`}
                          >
                            {active
                              ? t.screening.selectedCandidateBtn
                              : t.screening.inspectCandidateBtn}
                            <span className="sr-only"> {displayName}</span>
                          </button>
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`no-wrap-control rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                            cand.mustHavePassed
                              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                              : "border-red-200 bg-red-50 text-red-900"
                          }`}
                        >
                          {cand.mustHavePassed
                            ? t.common.mustHavePassed
                            : t.common.mustHaveFailed}
                        </span>

                        {cand.mustHavePassed && !passesThreshold && (
                          <span className="no-wrap-control rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900">
                            {t.common.belowThreshold} (&lt;{threshold}%)
                          </span>
                        )}

                        {cand.status !== "MISSING_MUST_HAVE" && (
                          <span className="no-wrap-control rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-800">
                            {formatCandidateStatus(cand.status)}
                          </span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </aside>

            {/* Evidence Inspector */}
            {selectedCandidate && (
              <section className="lg:col-span-8 space-y-5">
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">
                        {selectedDisplayName}
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {selectedMasked
                          ? "[CONTACT MASKED]"
                          : `${selectedCandidate.email || "No email"} · ${selectedCandidate.location || "Location unspecified"}`}
                        {" · "}
                        {formatEngineLabel(selectedCandidate.engineUsed)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedCandidate.mustHavePassed && (
                        <span
                          className={`no-wrap-control rounded-full border px-2.5 py-1 text-xs font-semibold ${
                            meetsPassThreshold(selectedCandidate, threshold)
                              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                              : "border-amber-200 bg-amber-50 text-amber-900"
                          }`}
                        >
                          {meetsPassThreshold(selectedCandidate, threshold)
                            ? `${t.common.meetsThreshold} (>=${threshold}%)`
                            : `${t.common.belowThreshold} (<${threshold}%)`}
                        </span>
                      )}
                      <span className="no-wrap-control rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 font-mono text-sm font-bold text-[#0369A1] tabular-nums">
                        {selectedCandidate.weightedScore.toFixed(1)} / 100
                      </span>
                    </div>
                  </div>

                  {/* Rubric Breakdown */}
                  <div className="mt-5">
                    <h3 className="text-sm font-semibold text-slate-900">
                      {t.screening.evidenceBreakdownTitle}
                    </h3>
                    <div className="mt-3 space-y-2.5">
                      {selectedCandidate.criterionResults.map((crit) => {
                        const isSelectedCrit =
                          activeCriterion?.criterionId === crit.criterionId;
                        return (
                          <article
                            key={crit.criterionId}
                            className={`w-full rounded-xl border p-3.5 transition ${
                              isSelectedCrit
                                ? "border-[#0369A1] bg-sky-50/50"
                                : "border-slate-200 bg-slate-50/50 hover:border-slate-300"
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <h4 className="text-sm font-semibold text-slate-900">
                                  {crit.label}
                                </h4>
                                <span className="no-wrap-control rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700">
                                  {formatCriterionCategory(crit.category)} · W{crit.weight}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`no-wrap-control inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                    crit.tier === "verified"
                                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                                      : crit.tier === "partial"
                                        ? "border-amber-200 bg-amber-50 text-amber-900"
                                        : "border-red-200 bg-red-50 text-red-900"
                                  }`}
                                >
                                  {crit.tier === "verified" ? (
                                    <CheckCircle2 className="h-3 w-3" strokeWidth={2} />
                                  ) : crit.tier === "partial" ? (
                                    <AlertTriangle className="h-3 w-3" strokeWidth={2} />
                                  ) : (
                                    <XCircle className="h-3 w-3" strokeWidth={2} />
                                  )}
                                  {formatEvidenceTier(crit.tier)}
                                </span>

                                <span className="no-wrap-control rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700">
                                  {formatVerificationStatus(crit.verificationStatus)}
                                </span>

                                <button
                                  type="button"
                                  aria-pressed={isSelectedCrit}
                                  onClick={() => setActiveCriterionId(crit.criterionId)}
                                  className={`no-wrap-control rounded-lg border px-2.5 py-0.5 text-[11px] font-semibold transition cursor-pointer ${
                                    isSelectedCrit
                                      ? "border-[#0369A1] bg-[#0369A1] text-white"
                                      : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
                                  }`}
                                >
                                  {isSelectedCrit
                                    ? t.screening.highlightedQuoteBtn
                                    : crit.evidenceQuote
                                      ? t.screening.highlightQuoteBtn
                                      : t.screening.reviewCriterionBtn}
                                  <span className="sr-only"> {crit.label}</span>
                                </button>
                              </div>
                            </div>

                            <p className="mt-1.5 text-xs text-slate-700">
                              {crit.rationaleEn}
                            </p>

                            {crit.evidenceQuote ? (
                              <blockquote className="mt-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 font-mono text-xs text-slate-900">
                                &ldquo;
                                {selectedMasked
                                  ? maskBlindText(crit.evidenceQuote, selectedCandidate)
                                  : crit.evidenceQuote}
                                &rdquo;
                              </blockquote>
                            ) : (
                              <p className="mt-2 text-xs italic text-slate-600">
                                {t.screening.noQuoteFound}
                              </p>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  </div>

                  {/* Highlighted Raw CV Excerpt */}
                  <div className="mt-5">
                    <h3 className="text-sm font-semibold text-slate-900">
                      {t.screening.cvPreviewTitle}
                    </h3>
                    <div
                      tabIndex={0}
                      role="region"
                      aria-label={t.screening.cvPreviewTitle}
                      className="mt-2 max-h-64 overflow-y-auto rounded-xl border border-slate-300 bg-slate-50 p-4 focus:border-[#0369A1] focus:outline-none"
                    >
                      <HighlightedCvText
                        text={selectedCandidate.rawCvText}
                        activeCriterion={activeCriterion}
                        masked={selectedMasked}
                        candidate={selectedCandidate}
                      />
                    </div>
                  </div>

                  {/* Gap-Targeted Technical Questions */}
                  <div className="mt-5">
                    <div className="flex items-center gap-2">
                      <HelpCircle className="h-4 w-4 text-[#0369A1]" strokeWidth={1.75} />
                      <h3 className="text-sm font-semibold text-slate-900">
                        {t.screening.interviewQuestionsTitle}
                      </h3>
                    </div>
                    <ul className="mt-2.5 space-y-2">
                      {selectedCandidate.interviewQuestions.map((q) => (
                        <li
                          key={q.id}
                          className="rounded-lg border border-slate-200 bg-white p-3"
                        >
                          <p className="text-sm font-medium text-slate-900">
                            {q.questionEn}
                          </p>
                          <p className="mt-1 text-xs text-slate-600">
                            {q.probingGoalEn}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Human Gate Decision Controls */}
                  <div className="mt-6 border-t border-slate-200 pt-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">
                        {t.screening.humanDecisionTitle}
                      </h3>
                      <HitlBadge kind="human" label={t.common.humanGateLabel} />
                    </div>

                    {selectedCandidate.weightedScore < threshold && (
                      <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                        {t.common.belowThresholdWarning}
                      </p>
                    )}

                    <label htmlFor="decision-note" className="sr-only">
                      {t.screening.humanDecisionTitle}
                    </label>
                    <textarea
                      id="decision-note"
                      rows={2}
                      value={decisionNote}
                      onChange={(e) => setDecisionNote(e.target.value)}
                      placeholder={t.screening.decisionNotePlaceholder}
                      className="mt-3 w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-[#0369A1] focus:outline-none"
                    />

                    <div className="mt-3 flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleDecision("shortlist")}
                        className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#166534] active:scale-[0.98] cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        {t.screening.approveBtn}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDecision("hold")}
                        className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 active:scale-[0.98] cursor-pointer"
                      >
                        <PauseCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
                        {t.screening.holdBtn}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDecision("reject")}
                        className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-900 transition hover:bg-red-100 active:scale-[0.98] cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
                        {t.screening.rejectBtn}
                      </button>

                      {(selectedCandidate.decision === "shortlist" ||
                        selectedCandidate.status === "SHORTLISTED" ||
                        selectedCandidate.status === "INTERVIEW_SCHEDULED") && (
                        <Link
                          href="/interviews"
                          className="no-wrap-control ml-auto inline-flex items-center gap-1.5 rounded-lg bg-[#0369A1] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#075985]"
                        >
                          <CalendarClock className="h-3.5 w-3.5" strokeWidth={1.75} />
                          {t.screening.scheduleInterviewCta}
                        </Link>
                      )}
                    </div>

                    {selectedCandidate.decision === "reject" && (
                      <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                        <p className="text-xs font-semibold text-slate-900">
                          {t.screening.rejectionEmailTitle}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-700">
                          {`Hi ${selectedDisplayName}, thank you for applying for ${activeRole.title}. Following our rubric review, we moved forward with candidates covering all mandatory criteria (${selectedCandidate.criterionResults.filter((c) => c.tier === "missing").map((c) => c.label).join(", ") || "current role scope"}).`}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
