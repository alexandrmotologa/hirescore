"use client";

import { useState } from "react";
import { RotateCcw, X } from "lucide-react";
import { useEscapeClose } from "@/lib/hooks/useEscapeClose";
import { useHiringStore } from "@/lib/storage/store";

function SettingsModalContent({ onClose }: { onClose: () => void }) {
  const {
    state,
    workspaceId,
    t,
    updatePolicy,
    restoreSampleWorkspace,
    pushToast,
  } = useHiringStore();
  const [passScoreThreshold, setPassScoreThreshold] = useState(
    state.policy.passScoreThreshold
  );
  const [blindModeDefault, setBlindModeDefault] = useState(
    state.policy.blindModeDefault
  );
  const [defaultInterviewDuration, setDefaultInterviewDuration] = useState<45 | 60>(
    state.policy.defaultInterviewDuration
  );
  const [webhookUrl, setWebhookUrl] = useState(state.policy.webhookUrl);
  const [errorMsg, setErrorMsg] = useState("");
  const [restoring, setRestoring] = useState(false);

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = webhookUrl.trim();
    if (trimmed) {
      try {
        const u = new URL(trimmed);
        const host = u.hostname.toLowerCase();
        if (
          (u.protocol !== "https:" && u.protocol !== "http:") ||
          host === "localhost" ||
          host.startsWith("127.") ||
          host.startsWith("10.") ||
          host.startsWith("192.168.") ||
          host.startsWith("169.254.") ||
          host.endsWith(".local") ||
          host.endsWith(".internal")
        ) {
          setErrorMsg(t.settings.invalidWebhookError);
          return;
        }
      } catch {
        setErrorMsg(t.settings.invalidWebhookError);
        return;
      }
    }

    updatePolicy({
      passScoreThreshold: Math.min(95, Math.max(30, Number(passScoreThreshold) || 70)),
      blindModeDefault,
      defaultInterviewDuration,
      webhookUrl: trimmed,
    });
    pushToast("success", t.settings.savedToast);
    onClose();
  }

  async function handleRestore() {
    setRestoring(true);
    try {
      await restoreSampleWorkspace();
      onClose();
    } finally {
      setRestoring(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2
              id="settings-modal-title"
              className="text-lg font-semibold text-slate-900"
            >
              {t.settings.title}
            </h2>
            <p className="mt-1 text-sm text-slate-600">{t.settings.subtitle}</p>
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

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="policy-pass-threshold"
              className="block text-sm font-medium text-slate-800"
            >
              {t.settings.passThresholdLabel}
            </label>
            <input
              id="policy-pass-threshold"
              type="number"
              min={30}
              max={95}
              value={passScoreThreshold}
              onChange={(e) => setPassScoreThreshold(Number(e.target.value))}
              className="mt-1.5 w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-[#0369A1] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="policy-duration"
              className="block text-sm font-medium text-slate-800"
            >
              {t.settings.defaultDurationLabel}
            </label>
            <select
              id="policy-duration"
              value={defaultInterviewDuration}
              onChange={(e) =>
                setDefaultInterviewDuration(Number(e.target.value) === 45 ? 45 : 60)
              }
              className="mt-1.5 w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0369A1] focus:outline-none"
            >
              <option value={45}>45 min</option>
              <option value={60}>60 min</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <label
              htmlFor="policy-blind-default"
              className="text-sm font-medium text-slate-800 cursor-pointer"
            >
              {t.settings.blindDefaultLabel}
            </label>
            <input
              id="policy-blind-default"
              type="checkbox"
              checked={blindModeDefault}
              onChange={(e) => setBlindModeDefault(e.target.checked)}
              className="h-4 w-4 accent-[#0369A1] cursor-pointer"
            />
          </div>

          <div>
            <label
              htmlFor="policy-webhook-url"
              className="block text-sm font-medium text-slate-800"
            >
              {t.settings.webhookUrlLabel}
            </label>
            <input
              id="policy-webhook-url"
              type="url"
              value={webhookUrl}
              onChange={(e) => {
                setWebhookUrl(e.target.value);
                setErrorMsg("");
              }}
              placeholder={t.settings.webhookPlaceholder}
              className="mt-1.5 w-full rounded-lg border border-slate-500 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-[#0369A1] focus:outline-none"
            />
            <p className="mt-1 text-xs text-slate-600">{t.settings.webhookHint}</p>
            {errorMsg && (
              <p className="mt-1.5 text-xs font-medium text-red-700">{errorMsg}</p>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            <span>{t.settings.sessionWorkspaceLabel}</span>
            <span className="font-mono font-medium text-slate-800">{workspaceId}</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              disabled={restoring}
              onClick={() => void handleRestore()}
              className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
              {t.common.restoreWorkspace}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="no-wrap-control rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="no-wrap-control rounded-lg bg-[#0369A1] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#075985] active:scale-[0.98] cursor-pointer"
              >
                {t.common.save}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export function SettingsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  useEscapeClose(open, onClose);
  if (!open) return null;
  return <SettingsModalContent onClose={onClose} />;
}
