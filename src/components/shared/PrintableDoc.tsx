"use client";

import { FileDown, FileText, Printer } from "lucide-react";
import { downloadTextFile } from "@/lib/utils/download";
import { useHiringStore } from "@/lib/storage/store";

export function PrintableDoc({
  title,
  fileBaseName,
  plainText,
  markdownText,
  children,
}: {
  title: string;
  fileBaseName: string;
  plainText: string;
  markdownText: string;
  children: React.ReactNode;
}) {
  const { t } = useHiringStore();

  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                `${fileBaseName}.txt`,
                plainText,
                "text/plain;charset=utf-8"
              )
            }
            className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 transition hover:bg-slate-50 active:scale-[0.98] cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5" strokeWidth={1.75} />
            {t.common.downloadTxt}
          </button>
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                `${fileBaseName}.md`,
                markdownText,
                "text/markdown;charset=utf-8"
              )
            }
            className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 transition hover:bg-slate-50 active:scale-[0.98] cursor-pointer"
          >
            <FileDown className="h-3.5 w-3.5" strokeWidth={1.75} />
            {t.common.downloadMd}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg bg-[#0369A1] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#075985] active:scale-[0.98] cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" strokeWidth={1.75} />
            {t.common.printA4}
          </button>
        </div>
      </div>
      <div className="print-only-sheet p-5">{children}</div>
    </div>
  );
}
