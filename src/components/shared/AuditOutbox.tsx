"use client";

import { useState } from "react";
import { Activity, Send } from "lucide-react";
import { formatChannelLabel, formatDeliveryStatus } from "@/lib/i18n/labels";
import { useHiringStore } from "@/lib/storage/store";

export function AuditOutbox() {
  const { state, locale, t, pushToast, markOutboxStatus } = useHiringStore();
  const [sendingId, setSendingId] = useState<string | null>(null);

  async function handleTestWebhook(outboxId: string, event: string, payload: Record<string, unknown>) {
    setSendingId(outboxId);
    try {
      const res = await fetch("/api/webhooks/dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          webhookUrl: state.policy.webhookUrl || undefined,
          event,
          payload,
        }),
      });
      const data = (await res.json()) as { delivered?: boolean; simulated?: boolean; error?: string };
      if (!res.ok) {
        markOutboxStatus(outboxId, "failed");
        pushToast("error", data.error || t.dashboard.webhookFailed);
        return;
      }
      if (data.delivered || data.simulated) {
        markOutboxStatus(outboxId, "sent");
        pushToast("success", t.dashboard.webhookSent);
      } else {
        markOutboxStatus(outboxId, "failed");
        pushToast("warning", t.dashboard.webhookFailed);
      }
    } catch {
      markOutboxStatus(outboxId, "failed");
      pushToast("error", t.dashboard.webhookFailed);
    } finally {
      setSendingId(null);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex items-center gap-2">
          <Activity className="h-4 w-4 text-sky-700" strokeWidth={1.75} />
          <h2 className="text-base font-semibold text-slate-900">
            {t.dashboard.auditTitle}
          </h2>
        </div>

        {state.auditLog.length === 0 ? (
          <p className="text-sm text-slate-600">{t.dashboard.noAudit}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {state.auditLog.slice(0, 8).map((entry) => (
              <li key={entry.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    {entry.actorName}
                  </span>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {entry.timestamp.slice(0, 16).replace("T", " ")}
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-700">
                  {locale === "ro" ? entry.summaryRo : entry.summaryEn}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex items-center gap-2">
          <Send className="h-4 w-4 text-sky-700" strokeWidth={1.75} />
          <h2 className="text-base font-semibold text-slate-900">
            {t.dashboard.outboxTitle}
          </h2>
        </div>

        {state.outbox.length === 0 ? (
          <p className="text-sm text-slate-600">{t.dashboard.noOutbox}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {state.outbox.slice(0, 6).map((msg) => (
              <li key={msg.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="no-wrap-control rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-800">
                      {formatChannelLabel(msg.channel, locale)}
                    </span>
                    <span className="text-xs font-medium text-slate-700">
                      {msg.recipient}
                    </span>
                  </div>
                  <span
                    className={`no-wrap-control rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      msg.deliveryStatus === "sent"
                        ? "bg-emerald-50 text-emerald-900 border border-emerald-200"
                        : msg.deliveryStatus === "failed"
                          ? "bg-red-50 text-red-900 border border-red-200"
                          : "bg-amber-50 text-amber-900 border border-amber-200"
                    }`}
                  >
                    {formatDeliveryStatus(msg.deliveryStatus, locale)}
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-medium text-slate-900">
                  {locale === "ro" && msg.subjectRo ? msg.subjectRo : msg.subject}
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  {locale === "ro" && msg.bodyPreviewRo
                    ? msg.bodyPreviewRo
                    : msg.bodyPreview}
                </p>
                <div className="mt-2">
                  <button
                    type="button"
                    disabled={sendingId === msg.id}
                    onClick={() =>
                      handleTestWebhook(msg.id, msg.workflow, msg.payloadJson)
                    }
                    className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 transition hover:bg-slate-50 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="h-3 w-3" strokeWidth={1.75} />
                    {t.dashboard.sendWebhook}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
