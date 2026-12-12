"use client";

import { BookOpen, Layers, X } from "lucide-react";
import { useEscapeClose } from "@/lib/hooks/useEscapeClose";
import { useHiringStore } from "@/lib/storage/store";

export function DemoGuideDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useHiringStore();
  useEscapeClose(open, onClose);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/45"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-guide-title"
    >
      <div
        className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-[#0369A1] shrink-0" strokeWidth={1.75} />
            <div>
              <h2 id="demo-guide-title" className="text-base font-semibold text-slate-900">
                {t.guide.title}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">{t.guide.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {t.guide.steps.map((step) => (
            <div
              key={step.title}
              className="rounded-xl border border-slate-200 bg-slate-50 p-4"
            >
              <h3 className="text-sm font-semibold text-slate-900">{step.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
                {step.detail}
              </p>
            </div>
          ))}

          <div className="rounded-xl border border-sky-200 bg-sky-50 p-4">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-sky-700 shrink-0" strokeWidth={1.75} />
              <h3 className="text-sm font-semibold text-sky-950">
                {t.guide.ecosystemTitle}
              </h3>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-sky-900">
              {t.guide.ecosystemNote}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
