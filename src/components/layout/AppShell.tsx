"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  CalendarClock,
  Eye,
  EyeOff,
  FileSearch,
  LayoutDashboard,
  ListChecks,
  Menu,
  MessageSquare,
  RotateCcw,
  Settings,
  ShieldCheck,
  X,
} from "lucide-react";
import { useHiringStore } from "@/lib/storage/store";
import { DemoGuideDrawer } from "./DemoGuideDrawer";
import { QaDrawer } from "./QaDrawer";
import { SettingsModal } from "./SettingsModal";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    state,
    locale,
    t,
    toasts,
    dismissToast,
    setLocale,
    setSelectedRoleId,
    toggleBlindMode,
    resetDemo,
  } = useHiringStore();

  const [guideOpen, setGuideOpen] = useState(false);
  const [qaOpen, setQaOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const navItems = [
    { href: "/", label: t.nav.commandCenter, icon: LayoutDashboard },
    { href: "/screening", label: t.nav.screening, icon: FileSearch },
    { href: "/interviews", label: t.nav.interviews, icon: CalendarClock },
    { href: "/roles", label: t.nav.roles, icon: ListChecks },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#0369A1] focus:px-3.5 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        {locale === "ro" ? "Sari la conținutul principal" : "Skip to main content"}
      </a>
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-4 min-w-0">
            <Link
              href="/"
              className="no-wrap-control flex items-center gap-2 text-slate-900 font-bold text-lg tracking-tight"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0369A1] text-white">
                <ShieldCheck className="h-4.5 w-4.5" strokeWidth={2} />
              </span>
              <span>hirescore</span>
            </Link>

            <nav aria-label="Main navigation" className="hidden lg:flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`no-wrap-control inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                      active
                        ? "bg-sky-50 text-[#0369A1] border border-sky-200"
                        : "text-slate-700 hover:bg-slate-100 hover:text-slate-900 border border-transparent"
                    }`}
                  >
                    <Icon className="h-4 w-4" strokeWidth={1.75} />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="Language switch"
              className="no-wrap-control inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5"
            >
              <button
                type="button"
                onClick={() => setLocale("en")}
                className={`no-wrap-control rounded-md px-2 py-1 text-xs font-semibold transition cursor-pointer ${
                  locale === "en"
                    ? "bg-[#0369A1] text-white"
                    : "text-slate-700 hover:text-slate-900"
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLocale("ro")}
                className={`no-wrap-control rounded-md px-2 py-1 text-xs font-semibold transition cursor-pointer ${
                  locale === "ro"
                    ? "bg-[#0369A1] text-white"
                    : "text-slate-700 hover:text-slate-900"
                }`}
              >
                RO
              </button>
            </div>

            <button
              type="button"
              onClick={() => setQaOpen(true)}
              className="no-wrap-control hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-[#0369A1] px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-[#075985] cursor-pointer"
            >
              <MessageSquare className="h-3.5 w-3.5" strokeWidth={1.75} />
              {t.common.askAssistant}
            </button>

            <button
              type="button"
              onClick={() => void resetDemo()}
              aria-label={t.common.resetDemo}
              title={t.common.resetDemo}
              className="no-wrap-control hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
              {t.common.resetDemo}
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label={t.common.settings}
              className="no-wrap-control hidden md:inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 transition hover:bg-slate-50 cursor-pointer"
            >
              <Settings className="h-4 w-4" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="no-wrap-control inline-flex lg:hidden items-center justify-center rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {mobileNavOpen ? (
                <X className="h-5 w-5" strokeWidth={1.75} />
              ) : (
                <Menu className="h-5 w-5" strokeWidth={1.75} />
              )}
            </button>
          </div>
        </div>

        {/* Role Context & Screening Mode Sub-Bar */}
        <div className="border-t border-slate-200 bg-slate-50/80">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6">
            <div className="flex items-center gap-2 min-w-0">
              <label
                htmlFor="active-role-select"
                className="no-wrap-control text-xs font-medium text-slate-600"
              >
                {t.common.activeRole}:
              </label>
              <select
                id="active-role-select"
                value={state.selectedRoleId}
                onChange={(e) => setSelectedRoleId(e.target.value)}
                className="max-w-[240px] sm:max-w-md truncate rounded-md border border-slate-500 bg-white px-2.5 py-1 text-xs font-semibold text-slate-900 focus:border-[#0369A1] focus:outline-none"
              >
                {state.roles.map((role) => (
                  <option key={role.id} value={role.id}>
                    {locale === "ro" ? role.titleRo : role.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleBlindMode}
                className={`no-wrap-control inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                  state.blindMode
                    ? "border-amber-300 bg-amber-50 text-amber-900"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {state.blindMode ? (
                  <EyeOff className="h-3.5 w-3.5" strokeWidth={1.75} />
                ) : (
                  <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
                )}
                {state.blindMode ? t.common.blindModeOn : t.common.blindModeOff}
              </button>

              <button
                type="button"
                onClick={() => setGuideOpen(true)}
                className="no-wrap-control hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50 cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
                {t.common.demoGuide}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Menu */}
        {mobileNavOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden">
            <nav className="grid grid-cols-2 gap-2">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileNavOpen(false)}
                    className={`no-wrap-control flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium ${
                      active
                        ? "border-sky-200 bg-sky-50 text-[#0369A1]"
                        : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    <Icon className="h-4 w-4" strokeWidth={1.75} />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={toggleBlindMode}
                className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 cursor-pointer"
              >
                {state.blindMode ? (
                  <EyeOff className="h-3.5 w-3.5" strokeWidth={1.75} />
                ) : (
                  <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
                )}
                {state.blindMode ? t.common.blindModeOn : t.common.blindModeOff}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  setQaOpen(true);
                }}
                className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg bg-[#0369A1] px-2.5 py-1.5 text-xs font-medium text-white cursor-pointer"
              >
                <MessageSquare className="h-3.5 w-3.5" strokeWidth={1.75} />
                {t.common.askAssistant}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  setGuideOpen(true);
                }}
                className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
                {t.common.demoGuide}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  setSettingsOpen(true);
                }}
                className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 cursor-pointer"
              >
                <Settings className="h-3.5 w-3.5" strokeWidth={1.75} />
                {t.common.settings}
              </button>
              <button
                type="button"
                onClick={() => void resetDemo()}
                className="no-wrap-control inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                {t.common.resetDemo}
              </button>
            </div>
          </div>
        )}
      </header>

      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 focus:outline-none">
        {children}
      </main>

      {/* Floating Toasts */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="no-print fixed bottom-4 right-4 z-50 flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg ${
                toast.tone === "success"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-950"
                  : toast.tone === "warning"
                    ? "border-amber-300 bg-amber-50 text-amber-950"
                    : toast.tone === "error"
                      ? "border-red-300 bg-red-50 text-red-950"
                      : "border-sky-300 bg-sky-50 text-sky-950"
              }`}
            >
              <span>{toast.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label={t.common.close}
                className="shrink-0 rounded p-0.5 hover:bg-black/5 cursor-pointer"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
          ))}
        </div>
      )}

      <DemoGuideDrawer open={guideOpen} onClose={() => setGuideOpen(false)} />
      <QaDrawer open={qaOpen} onClose={() => setQaOpen(false)} />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
