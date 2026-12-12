"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { createSeedState } from "../data/seed";
import { getDictionary, Dictionary } from "../i18n";
import {
  applyAddCandidateEvaluation,
  applyCandidateDecision,
  applyScheduleInterview,
  applyUpdateInterviewScorecard,
  applyUpdatePolicy,
  applyUpsertRole,
  makeId,
} from "./local-store";
import { PostgresStore } from "./postgres-adapter";
import {
  CandidateDecision,
  CandidateEvaluation,
  CompanyPolicy,
  HiringState,
  JobRole,
  Locale,
  OutboxMessage,
  ScheduledInterview,
} from "./types";

export interface ToastNotice {
  id: string;
  tone: "info" | "success" | "warning" | "error";
  message: string;
}

interface HiringStoreContextValue {
  state: HiringState;
  loaded: boolean;
  locale: Locale;
  t: Dictionary;
  toasts: ToastNotice[];
  pushToast: (tone: ToastNotice["tone"], message: string) => void;
  dismissToast: (id: string) => void;
  setLocale: (locale: Locale) => void;
  setSelectedRoleId: (roleId: string) => void;
  toggleBlindMode: () => void;
  addCandidateEvaluation: (
    payload: Omit<
      CandidateEvaluation,
      "id" | "decision" | "decisionNote" | "decidedBy" | "decidedAt" | "screenedAt"
    >
  ) => CandidateEvaluation;
  decideCandidate: (params: {
    candidateId: string;
    decision: Exclude<CandidateDecision, "pending">;
    note: string;
    actorName: string;
  }) => void;
  scheduleInterview: (params: {
    candidateId: string;
    roleId: string;
    interviewerIds: string[];
    startIso: string;
    endIso: string;
    durationMinutes: 45 | 60;
    meetingLink: string;
  }) => void;
  updateInterviewScorecard: (
    interviewId: string,
    updates: {
      scorecardNotes: string;
      ratings: Record<string, number>;
      recommendation: ScheduledInterview["recommendation"];
      status: ScheduledInterview["status"];
    }
  ) => void;
  upsertRole: (role: JobRole) => void;
  updatePolicy: (policy: CompanyPolicy) => void;
  markOutboxStatus: (outboxId: string, status: OutboxMessage["deliveryStatus"]) => void;
  resetDemo: () => Promise<void>;
}

const HiringStoreContext = createContext<HiringStoreContextValue | null>(null);

export function HiringStoreProvider({ children }: { children: React.ReactNode }) {
  const store = useMemo(() => new PostgresStore("default"), []);

  const [state, setState] = useState<HiringState>(() => createSeedState());
  const [loaded, setLoaded] = useState(false);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  useEffect(() => {
    let active = true;
    store.loadState().then((initial) => {
      if (!active) return;
      setState(initial);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [store]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (tone: ToastNotice["tone"], message: string) => {
      const id = makeId("toast");
      setToasts((prev) => [...prev.slice(-3), { id, tone, message }]);
      setTimeout(() => {
        dismissToast(id);
      }, 4800);
    },
    [dismissToast]
  );

  const commitState = useCallback((updater: (prev: HiringState) => HiringState) => {
    setState((prev) => {
      const next = updater(prev);
      void store.saveState(next);
      return next;
    });
  }, [store]);

  const setLocale = useCallback(
    (locale: Locale) => {
      commitState((prev) => ({ ...prev, locale }));
    },
    [commitState]
  );

  const setSelectedRoleId = useCallback(
    (roleId: string) => {
      commitState((prev) => ({ ...prev, selectedRoleId: roleId }));
    },
    [commitState]
  );

  const toggleBlindMode = useCallback(() => {
    commitState((prev) => ({ ...prev, blindMode: !prev.blindMode }));
  }, [commitState]);

  const addCandidateEvaluation = useCallback(
    (
      payload: Omit<
        CandidateEvaluation,
        "id" | "decision" | "decisionNote" | "decidedBy" | "decidedAt" | "screenedAt"
      >
    ) => {
      let created: CandidateEvaluation | null = null;
      commitState((prev) => {
        const next = applyAddCandidateEvaluation(prev, payload);
        created = next.candidates[0];
        return next;
      });
      return created!;
    },
    [commitState]
  );

  const decideCandidate = useCallback(
    (params: {
      candidateId: string;
      decision: Exclude<CandidateDecision, "pending">;
      note: string;
      actorName: string;
    }) => {
      commitState((prev) => applyCandidateDecision(prev, params));
    },
    [commitState]
  );

  const scheduleInterview = useCallback(
    (params: {
      candidateId: string;
      roleId: string;
      interviewerIds: string[];
      startIso: string;
      endIso: string;
      durationMinutes: 45 | 60;
      meetingLink: string;
    }) => {
      commitState((prev) => applyScheduleInterview(prev, params));
    },
    [commitState]
  );

  const updateInterviewScorecard = useCallback(
    (
      interviewId: string,
      updates: {
        scorecardNotes: string;
        ratings: Record<string, number>;
        recommendation: ScheduledInterview["recommendation"];
        status: ScheduledInterview["status"];
      }
    ) => {
      commitState((prev) =>
        applyUpdateInterviewScorecard(prev, interviewId, updates)
      );
    },
    [commitState]
  );

  const upsertRole = useCallback(
    (role: JobRole) => {
      commitState((prev) => applyUpsertRole(prev, role));
    },
    [commitState]
  );

  const updatePolicy = useCallback(
    (policy: CompanyPolicy) => {
      commitState((prev) => applyUpdatePolicy(prev, policy));
    },
    [commitState]
  );

  const markOutboxStatus = useCallback(
    (outboxId: string, deliveryStatus: OutboxMessage["deliveryStatus"]) => {
      commitState((prev) => ({
        ...prev,
        outbox: prev.outbox.map((m) =>
          m.id === outboxId ? { ...m, deliveryStatus } : m
        ),
      }));
    },
    [commitState]
  );

  const resetDemo = useCallback(async () => {
    const fresh = await store.resetState();
    setState(fresh);
    const dict = getDictionary(fresh.locale);
    pushToast("info", dict.common.demoResetSuccess);
  }, [pushToast, store]);

  const t = useMemo(() => getDictionary(state.locale), [state.locale]);

  const value = useMemo<HiringStoreContextValue>(
    () => ({
      state,
      loaded,
      locale: state.locale,
      t,
      toasts,
      pushToast,
      dismissToast,
      setLocale,
      setSelectedRoleId,
      toggleBlindMode,
      addCandidateEvaluation,
      decideCandidate,
      scheduleInterview,
      updateInterviewScorecard,
      upsertRole,
      updatePolicy,
      markOutboxStatus,
      resetDemo,
    }),
    [
      state,
      loaded,
      t,
      toasts,
      pushToast,
      dismissToast,
      setLocale,
      setSelectedRoleId,
      toggleBlindMode,
      addCandidateEvaluation,
      decideCandidate,
      scheduleInterview,
      updateInterviewScorecard,
      upsertRole,
      updatePolicy,
      markOutboxStatus,
      resetDemo,
    ]
  );

  return (
    <HiringStoreContext.Provider value={value}>
      {children}
    </HiringStoreContext.Provider>
  );
}

export function useHiringStore(): HiringStoreContextValue {
  const ctx = useContext(HiringStoreContext);
  if (!ctx) {
    throw new Error("useHiringStore must be used inside HiringStoreProvider");
  }
  return ctx;
}
