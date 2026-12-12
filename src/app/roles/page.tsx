"use client";

import { useState } from "react";
import { FileSpreadsheet, Plus, Save, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { getCandidateDisplayName } from "@/lib/domain/blind";
import { formatCandidateStatus } from "@/lib/i18n/labels";
import { makeId } from "@/lib/storage/local-store";
import { useHiringStore } from "@/lib/storage/store";
import { JobRole, RubricCriterion } from "@/lib/storage/types";
import { buildCsvDocument, downloadTextFile } from "@/lib/utils/download";

export default function RolesPage() {
  const {
    state,
    locale,
    t,
    pushToast,
    setSelectedRoleId,
    upsertRole,
  } = useHiringStore();

  const activeRole =
    state.roles.find((r) => r.id === state.selectedRoleId) ?? state.roles[0];

  const [draftRole, setDraftRole] = useState<JobRole>(activeRole);

  function handleSelectRole(r: JobRole) {
    setSelectedRoleId(r.id);
    setDraftRole(r);
  }

  function handleNewRole() {
    const fresh: JobRole = {
      id: makeId("role"),
      title: "New Engineering Role",
      titleRo: "Rol Nou Inginerie",
      department: "Engineering",
      location: "Chisinau / Remote",
      status: "active",
      jdText:
        "Describe core technical responsibilities, mandatory tools, and expected delivery outcomes.",
      criteria: [
        {
          id: makeId("crit"),
          label: "Core Domain Expertise",
          labelRo: "Expertiză Tehnică Principală",
          category: "must_have",
          weight: 10,
          minYears: 2,
          keywords: ["typescript", "api"],
        },
      ],
    };
    setDraftRole(fresh);
  }

  function updateCriterion(
    idx: number,
    patch: Partial<RubricCriterion>
  ) {
    setDraftRole((prev) => ({
      ...prev,
      criteria: prev.criteria.map((c, i) => (i === idx ? { ...c, ...patch } : c)),
    }));
  }

  function addCriterion() {
    if (draftRole.criteria.length >= 25) return;
    setDraftRole((prev) => ({
      ...prev,
      criteria: [
        ...prev.criteria,
        {
          id: makeId("crit"),
          label: "New Skill Criterion",
          labelRo: "Criteriu Nou",
          category: "nice_to_have",
          weight: 5,
          minYears: null,
          keywords: ["skill"],
        },
      ],
    }));
  }

  function removeCriterion(idx: number) {
    if (draftRole.criteria.length <= 1) return;
    setDraftRole((prev) => ({
      ...prev,
      criteria: prev.criteria.filter((_, i) => i !== idx),
    }));
  }

  function handleSaveRole(e: React.FormEvent) {
    e.preventDefault();
    if (draftRole.title.trim().length < 2 || draftRole.jdText.trim().length < 20) {
      return;
    }
    upsertRole(draftRole);
    pushToast("success", t.roles.roleSavedToast);
  }

  function handleExportCsv() {
    const roleCandidates = state.candidates.filter(
      (c) => c.roleId === activeRole.id
    );
    const headers = [
      "Candidate",
      "Email",
      "Language",
      "YearsExperience",
      "WeightedScore",
      "MustHavePassed",
      "Status",
      "VerifiedQuotes",
      "UnverifiedClaims",
    ];
    const rows = roleCandidates.map((cand, idx) => {
      const displayName = getCandidateDisplayName(
        cand,
        idx,
        state.blindMode,
        locale
      );
      const verifiedQuotes = cand.criterionResults.filter(
        (r) => r.verificationStatus === "verified_quote"
      ).length;
      const unverified = cand.criterionResults.filter(
        (r) => r.verificationStatus === "unverified_claim"
      ).length;

      return [
        displayName,
        state.blindMode ? "[MASKED]" : cand.email,
        cand.detectedLanguage.toUpperCase(),
        cand.yearsExperience,
        cand.weightedScore,
        cand.mustHavePassed ? "YES" : "NO",
        formatCandidateStatus(cand.status, locale),
        verifiedQuotes,
        unverified,
      ];
    });

    const csv = buildCsvDocument(headers, rows);
    downloadTextFile(
      `hirescore-${activeRole.id}-evaluations.csv`,
      csv,
      "text/csv;charset=utf-8"
    );
    pushToast("success", t.roles.csvExportedToast);
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {t.roles.title}
            </h1>
            <p className="mt-1 max-w-3xl text-sm text-slate-600">
              {t.roles.subtitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <FileSpreadsheet className="h-4 w-4" strokeWidth={1.75} />
              {t.roles.exportCsvBtn}
            </button>
            <button
              type="button"
              onClick={handleNewRole}
              className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg bg-[#0369A1] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#075985] cursor-pointer"
            >
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              {t.roles.createRoleBtn}
            </button>
          </div>
        </div>

        {/* Active Policy & Role Switcher */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <aside className="lg:col-span-4 space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
              {state.roles.map((r) => {
                const selected = r.id === activeRole.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => handleSelectRole(r)}
                    className={`w-full rounded-lg border p-3 text-left transition cursor-pointer ${
                      selected
                        ? "border-[#0369A1] bg-sky-50/70"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <p className="text-sm font-semibold text-slate-900">
                      {locale === "ro" ? r.titleRo : r.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {r.department} · {r.criteria.length} criteria
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h2 className="text-sm font-semibold text-slate-900">
                {t.roles.policySummaryTitle}
              </h2>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-600">{t.settings.passThresholdLabel}</dt>
                  <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                    {state.policy.passScoreThreshold}%
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-600">{t.settings.defaultDurationLabel}</dt>
                  <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                    {state.policy.defaultInterviewDuration} min
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-600">{t.settings.blindDefaultLabel}</dt>
                  <dd className="font-mono font-semibold text-slate-900">
                    {state.policy.blindModeDefault ? "ON" : "OFF"}
                  </dd>
                </div>
              </dl>
            </div>
          </aside>

          {/* Role Rubric Editor */}
          <form
            onSubmit={handleSaveRole}
            className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-5 space-y-5"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="role-title-en" className="block text-xs font-semibold text-slate-700">
                  {t.roles.roleTitleEn}
                </label>
                <input
                  id="role-title-en"
                  type="text"
                  required
                  value={draftRole.title}
                  onChange={(e) =>
                    setDraftRole((prev) => ({ ...prev, title: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-500 px-3 py-2 text-sm text-slate-900 focus:border-[#0369A1] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="role-title-ro" className="block text-xs font-semibold text-slate-700">
                  {t.roles.roleTitleRo}
                </label>
                <input
                  id="role-title-ro"
                  type="text"
                  required
                  value={draftRole.titleRo}
                  onChange={(e) =>
                    setDraftRole((prev) => ({ ...prev, titleRo: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-500 px-3 py-2 text-sm text-slate-900 focus:border-[#0369A1] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="role-dept" className="block text-xs font-semibold text-slate-700">
                  {t.roles.departmentLabel}
                </label>
                <input
                  id="role-dept"
                  type="text"
                  required
                  value={draftRole.department}
                  onChange={(e) =>
                    setDraftRole((prev) => ({ ...prev, department: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-500 px-3 py-2 text-sm text-slate-900 focus:border-[#0369A1] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="role-location" className="block text-xs font-semibold text-slate-700">
                  {t.roles.locationLabel}
                </label>
                <input
                  id="role-location"
                  type="text"
                  required
                  value={draftRole.location}
                  onChange={(e) =>
                    setDraftRole((prev) => ({ ...prev, location: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-500 px-3 py-2 text-sm text-slate-900 focus:border-[#0369A1] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="role-jd-text" className="block text-xs font-semibold text-slate-700">
                {t.roles.jdLabel}
              </label>
              <textarea
                id="role-jd-text"
                rows={3}
                required
                minLength={20}
                maxLength={12000}
                value={draftRole.jdText}
                onChange={(e) =>
                  setDraftRole((prev) => ({ ...prev, jdText: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-[#0369A1] focus:outline-none"
              />
            </div>

            <div className="space-y-3 border-t border-slate-200 pt-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  {t.roles.criteriaTitle}
                </h2>
                <button
                  type="button"
                  onClick={addCriterion}
                  className="no-wrap-control inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                  {t.roles.addCriterionBtn}
                </button>
              </div>

              {draftRole.criteria.map((crit, idx) => (
                <div
                  key={crit.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3"
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor={`crit-en-${crit.id}`} className="block text-[11px] font-medium text-slate-600">
                        {t.roles.criterionLabelEn}
                      </label>
                      <input
                        id={`crit-en-${crit.id}`}
                        type="text"
                        value={crit.label}
                        onChange={(e) =>
                          updateCriterion(idx, { label: e.target.value })
                        }
                        className="mt-1 w-full rounded border border-slate-500 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label htmlFor={`crit-ro-${crit.id}`} className="block text-[11px] font-medium text-slate-600">
                        {t.roles.criterionLabelRo}
                      </label>
                      <input
                        id={`crit-ro-${crit.id}`}
                        type="text"
                        value={crit.labelRo}
                        onChange={(e) =>
                          updateCriterion(idx, { labelRo: e.target.value })
                        }
                        className="mt-1 w-full rounded border border-slate-500 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div>
                      <label htmlFor={`crit-cat-${crit.id}`} className="block text-[11px] font-medium text-slate-600">
                        {t.roles.categoryLabel}
                      </label>
                      <select
                        id={`crit-cat-${crit.id}`}
                        value={crit.category}
                        onChange={(e) =>
                          updateCriterion(idx, {
                            category:
                              e.target.value === "must_have"
                                ? "must_have"
                                : "nice_to_have",
                          })
                        }
                        className="mt-1 w-full rounded border border-slate-500 bg-white px-2 py-1.5 text-xs text-slate-900"
                      >
                        <option value="must_have">Must-Have</option>
                        <option value="nice_to_have">Nice-to-Have</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor={`crit-w-${crit.id}`} className="block text-[11px] font-medium text-slate-600">
                        {t.roles.weightLabel}
                      </label>
                      <input
                        id={`crit-w-${crit.id}`}
                        type="number"
                        min={1}
                        max={10}
                        value={crit.weight}
                        onChange={(e) =>
                          updateCriterion(idx, {
                            weight: Math.min(10, Math.max(1, Number(e.target.value) || 1)),
                          })
                        }
                        className="mt-1 w-full rounded border border-slate-500 bg-white px-2 py-1.5 text-xs text-slate-900 tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor={`crit-yrs-${crit.id}`} className="block text-[11px] font-medium text-slate-600">
                        {t.roles.minYearsLabel}
                      </label>
                      <input
                        id={`crit-yrs-${crit.id}`}
                        type="number"
                        min={0}
                        max={20}
                        value={crit.minYears ?? ""}
                        onChange={(e) =>
                          updateCriterion(idx, {
                            minYears: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        className="mt-1 w-full rounded border border-slate-500 bg-white px-2 py-1.5 text-xs text-slate-900 tabular-nums"
                      />
                    </div>
                    <div className="flex items-end justify-end">
                      <button
                        type="button"
                        disabled={draftRole.criteria.length <= 1}
                        onClick={() => removeCriterion(idx)}
                        aria-label={`Remove criterion ${crit.label}`}
                        className="rounded-lg border border-red-200 bg-white p-2 text-red-700 hover:bg-red-50 disabled:opacity-40 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor={`crit-kw-${crit.id}`} className="block text-[11px] font-medium text-slate-600">
                      {t.roles.keywordsLabel}
                    </label>
                    <input
                      id={`crit-kw-${crit.id}`}
                      type="text"
                      value={crit.keywords.join(", ")}
                      onChange={(e) =>
                        updateCriterion(idx, {
                          keywords: e.target.value
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                      className="mt-1 w-full rounded border border-slate-500 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end border-t border-slate-200 pt-4">
              <button
                type="submit"
                className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg bg-[#0369A1] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#075985] cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" strokeWidth={1.75} />
                {t.roles.saveRoleBtn}
              </button>
            </div>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
