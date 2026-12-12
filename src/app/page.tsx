"use client";

import Link from "next/link";
import {
  Briefcase,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  FileSearch,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AuditOutbox } from "@/components/shared/AuditOutbox";
import { HitlBadge } from "@/components/shared/HitlBadge";
import { useHiringStore } from "@/lib/storage/store";

export default function CommandCenterPage() {
  const { state, t } = useHiringStore();

  const activeRolesCount = state.roles.filter((r) => r.status === "active").length;
  const screenedCount = state.candidates.length;
  const shortlistedCount = state.candidates.filter(
    (c) => c.status === "SHORTLISTED" || c.status === "INTERVIEW_SCHEDULED"
  ).length;
  const scheduledCount = state.scheduledInterviews.filter(
    (s) => s.status !== "cancelled"
  ).length;

  const kpis = [
    {
      label: t.dashboard.kpiActiveRoles,
      value: activeRolesCount,
      href: "/roles",
      icon: Briefcase,
    },
    {
      label: t.dashboard.kpiScreened,
      value: screenedCount,
      href: "/screening",
      icon: FileSearch,
    },
    {
      label: t.dashboard.kpiShortlisted,
      value: shortlistedCount,
      href: "/screening",
      icon: Users,
    },
    {
      label: t.dashboard.kpiScheduled,
      value: scheduledCount,
      href: "/interviews",
      icon: CalendarCheck2,
    },
    {
      label: t.dashboard.kpiMinutesSaved,
      value: state.metrics.minutesSavedTotal,
      href: "#audit-outbox",
      icon: Clock,
    },
  ];

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {t.dashboard.title}
            </h1>
            <p className="mt-1 max-w-3xl text-sm text-slate-600">
              {t.dashboard.subtitle}
            </p>
          </div>
          <Link
            href="/screening"
            className="no-wrap-control inline-flex items-center gap-2 rounded-lg bg-[#0369A1] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#075985] active:scale-[0.98]"
          >
            <FileSearch className="h-4 w-4" strokeWidth={1.75} />
            {t.nav.screening}
          </Link>
        </div>

        {/* Clickable KPI Strip */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {kpis.map((kpi) => {
            const Icon = kpi.icon;
            return (
              <Link
                key={kpi.label}
                href={kpi.href}
                className="group rounded-xl border border-slate-200 bg-white p-4 transition hover:border-sky-300 hover:bg-sky-50/40"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-600">
                    {kpi.label}
                  </span>
                  <Icon
                    className="h-4 w-4 text-sky-700 transition group-hover:scale-105"
                    strokeWidth={1.75}
                  />
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                  {kpi.value}
                </p>
              </Link>
            );
          })}
        </div>

        {/* Automation vs Human Gate Matrix */}
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {t.dashboard.matrixTitle}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {t.dashboard.matrixSubtitle}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <HitlBadge kind="autopilot" label={t.common.autopilotLabel} />
              <HitlBadge kind="human" label={t.common.humanGateLabel} />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 pr-4">{t.dashboard.matrixStageHeader}</th>
                  <th className="py-2.5 px-4">{t.dashboard.matrixAutopilotHeader}</th>
                  <th className="py-2.5 pl-4">{t.dashboard.matrixHumanHeader}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {t.dashboard.matrixRows.map((row) => (
                  <tr key={row.stage}>
                    <td className="py-3 pr-4 font-semibold text-slate-900 align-top whitespace-nowrap">
                      {row.stage}
                    </td>
                    <td className="py-3 px-4 text-slate-700 align-top">
                      <span className="inline-flex items-start gap-2">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-sky-700"
                          strokeWidth={1.75}
                        />
                        <span>{row.autopilot}</span>
                      </span>
                    </td>
                    <td className="py-3 pl-4 text-slate-700 align-top">
                      {row.human}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div id="audit-outbox">
          <AuditOutbox />
        </div>
      </div>
    </AppShell>
  );
}
