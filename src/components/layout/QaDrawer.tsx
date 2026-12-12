"use client";

import { useState } from "react";
import { MessageSquare, Send, X } from "lucide-react";
import { ActionLoader } from "@/components/shared/ActionLoader";
import { QA_MAX_INPUT_CHARS } from "@/lib/domain/qa-assistant";
import { useEscapeClose } from "@/lib/hooks/useEscapeClose";
import { formatEngineLabel } from "@/lib/i18n/labels";
import { useHiringStore } from "@/lib/storage/store";
import { AiEngineUsed } from "@/lib/storage/types";

interface QaTurn {
  id: string;
  question: string;
  answer: string;
  engine: AiEngineUsed;
}

export function QaDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { state, locale, t, pushToast } = useHiringStore();
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [turns, setTurns] = useState<QaTurn[]>([]);

  useEscapeClose(open, onClose);

  if (!open) return null;

  async function submitQuestion(rawQuestion: string) {
    const trimmed = rawQuestion.trim();
    if (!trimmed || loading) return;

    setLoading(true);
    try {
      const res = await fetch("/api/ai/qa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: trimmed.slice(0, QA_MAX_INPUT_CHARS),
          locale,
          state,
        }),
      });
      const data = (await res.json()) as {
        answer?: string;
        engineUsed?: AiEngineUsed;
        noticeReason?: string;
        error?: string;
      };
      if (!res.ok || !data.answer) {
        pushToast("error", data.error || t.common.providerErrorNotice);
        return;
      }

      if (data.noticeReason === "rate_limited") {
        pushToast("warning", t.common.rateLimitNotice);
      }

      setTurns((prev) => [
        ...prev,
        {
          id: `qa_${Date.now()}`,
          question: trimmed,
          answer: data.answer!,
          engine: data.engineUsed ?? "deterministic-fallback",
        },
      ]);
      setQuestion("");
    } catch {
      pushToast("error", t.common.providerErrorNotice);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/45"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="qa-drawer-title"
    >
      <div
        className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5">
          <div className="flex items-center gap-2.5">
            <MessageSquare className="h-5 w-5 text-[#0369A1] shrink-0" strokeWidth={1.75} />
            <div>
              <h2 id="qa-drawer-title" className="text-base font-semibold text-slate-900">
                {t.qa.title}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">{t.qa.subtitle}</p>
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
          {turns.length === 0 && (
            <div className="space-y-2">
              {t.qa.suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => submitQuestion(suggestion)}
                  className="block w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-sm text-slate-800 transition hover:border-sky-300 hover:bg-sky-50 cursor-pointer"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          )}

          {turns.map((turn) => (
            <div key={turn.id} className="space-y-2">
              <div className="rounded-lg bg-[#0369A1] px-3.5 py-2.5 text-sm text-white">
                {turn.question}
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                <p className="text-sm leading-relaxed text-slate-800">{turn.answer}</p>
                <p className="mt-1.5 font-mono text-[11px] text-slate-500">
                  {formatEngineLabel(turn.engine, locale)}
                </p>
              </div>
            </div>
          ))}

          <ActionLoader active={loading} label={t.common.loading} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitQuestion(question);
          }}
          className="border-t border-slate-200 p-4"
        >
          <textarea
            rows={3}
            maxLength={QA_MAX_INPUT_CHARS}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={t.qa.placeholder}
            className="w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-[#0369A1] focus:outline-none"
          />
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {question.length}/{QA_MAX_INPUT_CHARS} {t.qa.charCount}
            </span>
            <button
              type="submit"
              disabled={loading || question.trim().length === 0}
              className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg bg-[#0369A1] px-3.5 py-1.5 text-sm font-medium text-white transition hover:bg-[#075985] disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" strokeWidth={1.75} />
              {t.qa.sendBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
