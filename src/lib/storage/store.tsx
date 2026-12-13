"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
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
  OutboxMessage,
  ScheduledInterview,
} from "./types";

const WORKSPACE_SESSION_KEY = "hirescore_workspace_id_v1";

function resolveBrowserWorkspaceId(): string {
  if (typeof window === "undefined") return "default";
  try {
    const existing = window.localStorage.getItem(WORKSPACE_SESSION_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,32}$/.test(existing)) {
      return existing;
    }
    const created = `ws_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 8)}`;
    window.localStorage.setItem(WORKSPACE_SESSION_KEY, created);
    return created;
  } catch {
    return "default";
  }
}

export interface ToastNotice {
  id: string;
  tone: "info" | "success" | "warning" | "error";
  message: string;
}

interface HiringStoreContextValue {
  state: HiringState;
  workspaceId: string;
  loaded: boolean;
  t: Dictionary;
  toasts: ToastNotice[];
  pushToast: (tone: ToastNotice["tone"], message: string) => void;
  dismissToast: (id: string) => void;
  setSelectedRoleId: (roleId: string) => void;
  toggleBlindMode: () => void;
  addCandidateEvaluation: (
    payload: Omit<
      CandidateEvaluation,
      "id" | "decision" | "decisionNote" | "decidedBy" | "decidedAt" | "screenedAt"
    >
  ) => { candidate: CandidateEvaluation; replacedExisting: boolean };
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
  }) => ScheduledInterview;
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
  markOutboxStatus: (
    outboxId: string,
    status: OutboxMessage["deliveryStatus"]
  ) => void;
  restoreSampleWorkspace: () => Promise<void>;
}

const HiringStoreContext = createContext<HiringStoreContextValue | null>(null);

export function HiringStoreProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const storeRef = useRef<PostgresStore | null>(null);
  const [workspaceId, setWorkspaceId] = useState<string>("default");
  const [state, setState] = useState<HiringState>(() => createSeedState());
  const [loaded, setLoaded] = useState(false);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  useEffect(() => {
    let active = true;
    const wsId = resolveBrowserWorkspaceId();
    const adapter = new PostgresStore(wsId);
    storeRef.current = adapter;

    adapter.loadState().then((initial) => {
      if (!active) return;
      setWorkspaceId(wsId);
      setState(initial);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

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

  const commitState = useCallback(
    (updater: (prev: HiringState) => HiringState) => {
      setState((prev) => {
        const next = updater(prev);
        void storeRef.current?.saveState(next);
        return next;
      });
    },
    []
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
      let result: { candidate: CandidateEvaluation; replacedExisting: boolean } | null = null;
      commitState((prev) => {
        const applied = applyAddCandidateEvaluation(prev, payload);
        result = {
          candidate: applied.state.candidates[0],
          replacedExisting: applied.replacedExisting,
        };
        return applied.state;
      });
      return result!;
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
      let created: ScheduledInterview | null = null;
      commitState((prev) => {
        const next = applyScheduleInterview(prev, params);
        created = next.scheduledInterviews[0];
        return next;
      });
      return created!;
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

  const restoreSampleWorkspace = useCallback(async () => {
    const adapter = storeRef.current ?? new PostgresStore(workspaceId);
    const fresh = await adapter.resetState();
    setState(fresh);
    const dict = getDictionary();
    pushToast("info", dict.common.workspaceRestoredSuccess);
  }, [pushToast, workspaceId]);

  const t = useMemo(() => getDictionary(), []);

  const value = useMemo<HiringStoreContextValue>(
    () => ({
      state,
      workspaceId,
      loaded,
      t,
      toasts,
      pushToast,
      dismissToast,
      setSelectedRoleId,
      toggleBlindMode,
      addCandidateEvaluation,
      decideCandidate,
      scheduleInterview,
      updateInterviewScorecard,
      upsertRole,
      updatePolicy,
      markOutboxStatus,
      restoreSampleWorkspace,
    }),
    [
      state,
      workspaceId,
      loaded,
      t,
      toasts,
      pushToast,
      dismissToast,
      setSelectedRoleId,
      toggleBlindMode,
      addCandidateEvaluation,
      decideCandidate,
      scheduleInterview,
      updateInterviewScorecard,
      upsertRole,
      updatePolicy,
      markOutboxStatus,
      restoreSampleWorkspace,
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
