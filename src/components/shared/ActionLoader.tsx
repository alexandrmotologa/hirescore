"use client";

import { Loader2 } from "lucide-react";

export function ActionLoader({
  active,
  label,
}: {
  active: boolean;
  label: string;
}) {
  if (!active) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm font-medium text-sky-900"
    >
      <Loader2 className="h-4 w-4 animate-spin text-sky-700 shrink-0" strokeWidth={2} />
      <span>{label}</span>
    </div>
  );
}
