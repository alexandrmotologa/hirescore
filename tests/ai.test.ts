import { describe, expect, it } from "vitest";
import {
  extractYearsExperience,
  parseCvProfileDeterministic,
  scoreCandidateDeterministic,
} from "@/lib/ai/fallback";
import { evaluateRateLimitStep } from "@/lib/ai/rate-limit";
import { createSeedState, SAMPLE_CV_FIXTURES, SEED_ROLES } from "@/lib/data/seed";
import {
  applyAddCandidateEvaluation,
  applyCandidateDecision,
  applyScheduleInterview,
  applyUpsertRole,
} from "@/lib/storage/local-store";

describe("deterministic multilingual CV parser and scorer", () => {
  it("extracts EN, RO, and RU CV profiles accurately", () => {
    const enProfile = parseCvProfileDeterministic(
      SAMPLE_CV_FIXTURES[0].rawCvText,
      SAMPLE_CV_FIXTURES[0].fileName
    );
    expect(enProfile.detectedLanguage).toBe("en");
    expect(enProfile.email).toBe("radu.gheorghita@example.md");

    const roProfile = parseCvProfileDeterministic(
      SAMPLE_CV_FIXTURES[1].rawCvText,
      SAMPLE_CV_FIXTURES[1].fileName
    );
    expect(roProfile.detectedLanguage).toBe("ro");

    const ruProfile = parseCvProfileDeterministic(
      SAMPLE_CV_FIXTURES[2].rawCvText,
      SAMPLE_CV_FIXTURES[2].fileName
    );
    expect(ruProfile.detectedLanguage).toBe("ru");
  });

  it("scores sample CVs with exact verified quotes and enforces Must-Have knock-out", () => {
    const role = SEED_ROLES[0];
    const raduScore = scoreCandidateDeterministic({
      role,
      rawCvText: SAMPLE_CV_FIXTURES[0].rawCvText,
      fileName: SAMPLE_CV_FIXTURES[0].fileName,
    });
    expect(raduScore.mustHavePassed).toBe(true);
    expect(raduScore.weightedScore).toBeGreaterThan(80);
    expect(
      raduScore.criterionResults.every(
        (c) => c.verificationStatus === "verified_quote"
      )
    ).toBe(true);

    // Russian CV has TypeScript + Vitest/Playwright, but uses MongoDB/Redis instead of PostgreSQL
    const andreiScore = scoreCandidateDeterministic({
      role,
      rawCvText: SAMPLE_CV_FIXTURES[2].rawCvText,
      fileName: SAMPLE_CV_FIXTURES[2].fileName,
    });
    expect(andreiScore.mustHavePassed).toBe(false);
    expect(andreiScore.status).toBe("MISSING_MUST_HAVE");
  });
});

describe("rate limiting and state mutations", () => {
  it("enforces 2-minute burst and daily cap limits", () => {
    const now = Date.UTC(2026, 11, 12, 10, 0, 0);
    const burst = evaluateRateLimitStep({
      windowHits: [now - 10_000, now - 8_000, now - 6_000, now - 4_000, now - 2_000],
      dayKey: "2026-12-12",
      dayCount: 5,
      nowMs: now,
    });
    expect(burst.info.allowed).toBe(false);
    expect(burst.info.limitReason).toBe("2m_burst");

    const daily = evaluateRateLimitStep({
      windowHits: [],
      dayKey: "2026-12-12",
      dayCount: 25,
      nowMs: now,
    });
    expect(daily.info.allowed).toBe(false);
    expect(daily.info.limitReason).toBe("daily_cap");
  });

  it("applies screening, human shortlist decision, and interview scheduling mutations", () => {
    const seed = createSeedState();
    const andreiEval = scoreCandidateDeterministic({
      role: SEED_ROLES[0],
      rawCvText: SAMPLE_CV_FIXTURES[2].rawCvText,
      fileName: SAMPLE_CV_FIXTURES[2].fileName,
    });

    const { state: added, replacedExisting } = applyAddCandidateEvaluation(
      seed,
      andreiEval
    );
    expect(replacedExisting).toBe(false);
    expect(added.candidates.length).toBe(seed.candidates.length + 1);

    const newCandId = added.candidates[0].id;
    const decided = applyCandidateDecision(added, {
      candidateId: newCandId,
      decision: "shortlist",
      note: "Strong React + Vitest; verify SQL ramp-up.",
      actorName: "Elena Rusu",
    });
    expect(decided.candidates[0].status).toBe("SHORTLISTED");

    const scheduled = applyScheduleInterview(decided, {
      candidateId: newCandId,
      roleId: SEED_ROLES[0].id,
      interviewerIds: ["int_elena", "int_dan"],
      startIso: "2026-12-15T09:00:00.000Z",
      endIso: "2026-12-15T10:00:00.000Z",
      durationMinutes: 60,
      meetingLink: "https://meet.jit.si/test-panel",
    });
    expect(scheduled.candidates[0].status).toBe("INTERVIEW_SCHEDULED");
    expect(scheduled.scheduledInterviews.length).toBe(
      seed.scheduledInterviews.length + 1
    );
  });

  it("deduplicates re-uploaded CVs per role and recalculates scores on rubric updates", () => {
    const seed = createSeedState();
    const firstEval = scoreCandidateDeterministic({
      role: SEED_ROLES[0],
      rawCvText: SAMPLE_CV_FIXTURES[0].rawCvText,
      fileName: SAMPLE_CV_FIXTURES[0].fileName,
    });
    const deduped = applyAddCandidateEvaluation(seed, firstEval);
    expect(deduped.replacedExisting).toBe(true);
    expect(deduped.state.candidates.length).toBe(seed.candidates.length);

    const updatedRole = {
      ...SEED_ROLES[0],
      criteria: [
        ...SEED_ROLES[0].criteria,
        {
          id: "crit_rust_added",
          label: "Rust Systems",
          labelRo: "Rust Systems",
          category: "must_have" as const,
          weight: 5,
          minYears: 2,
          keywords: ["rust", "cargo"],
        },
      ],
    };
    const rescored = applyUpsertRole(seed, updatedRole);
    const raduAfter = rescored.candidates.find(
      (c) => c.fileName === SAMPLE_CV_FIXTURES[0].fileName
    );
    expect(raduAfter).toBeDefined();
    expect(raduAfter?.mustHavePassed).toBe(false);
    expect(raduAfter?.criterionResults.length).toBe(updatedRole.criteria.length);
  });

  it("parses employment date ranges without inflating score from standalone birth years", () => {
    expect(extractYearsExperience("Born: 1996, Residence: Chisinau")).toBe(2);
    expect(
      extractYearsExperience("Software Engineer (2019 - 2023) at Acme Corp")
    ).toBe(4);
    expect(
      extractYearsExperience("Explicit experience: 6 years in backend systems")
    ).toBe(6);
  });
});
