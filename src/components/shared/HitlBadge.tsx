"use client";

import { Bot, ShieldCheck } from "lucide-react";

export function HitlBadge({
  kind,
  label,
}: {
  kind: "human" | "autopilot";
  label: string;
}) {
  if (kind === "human") {
    return (
      <span className="no-wrap-control inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-900">
        <ShieldCheck className="h-3.5 w-3.5 text-amber-700" strokeWidth={1.75} />
        {label}
      </span>
    );
  }
  return (
    <span className="no-wrap-control inline-flex items-center gap-1.5 rounded-full border border-sky-300 bg-sky-50 px-2.5 py-0.5 text-xs font-medium text-sky-900">
      <Bot className="h-3.5 w-3.5 text-sky-700" strokeWidth={1.75} />
      {label}
    </span>
  );
}
