import { describe, expect, it } from "vitest";
import {
  enforceEvidenceGrounding,
  verifyVerbatimQuote,
} from "@/lib/domain/quote-verifier";
import {
  buildGapTargetedQuestions,
  computeWeightedRubricScore,
  meetsPassThreshold,
  recalculateCandidateForRole,
  sortCandidatesLeaderboard,
  truncateAtWord,
} from "@/lib/domain/rubric";
import {
  buildHrAutopilotHandoffPayload,
  formatHrAutopilotOnboardingBrief,
} from "@/lib/domain/handoff";
import {
  getCandidateDisplayName,
  maskBlindText,
} from "@/lib/domain/blind";
import {
  buildInterviewIcs,
  findConflictFreeSlots,
  getPublicHoliday,
} from "@/lib/domain/scheduler";
import {
  resolveAndVerifyPublicWebhookUrl,
  validatePublicWebhookUrl,
} from "@/lib/utils/security";
import { buildCsvDocument, escapeCsvCell } from "@/lib/utils/download";
import {
  createSeedState,
  getDefaultStartDateIso,
  SEED_INTERVIEWERS,
  SEED_ROLES,
} from "@/lib/data/seed";

describe("quote-verifier", () => {
  it("verifies exact quotes with whitespace, Romanian diacritic, and soft-hyphen normalization", () => {
    const rawCv =
      "Experiență practică:\n- Dezvoltare aplicaţii în Type-\nScript și PostgreSQL cu politici RLS în producție.";
    const match = verifyVerbatimQuote(
      rawCv,
      "Dezvoltare aplicații în TypeScript și PostgreSQL cu politici RLS"
    );
    expect(match.verified).toBe(true);
    expect(match.matchStart).toBeTypeOf("number");
    expect(match.matchEnd).toBeGreaterThan(match.matchStart!);
    expect(rawCv.slice(match.matchStart!, match.matchEnd!)).toContain("PostgreSQL");
  });

  it("downgrades hallucinated LLM quotes to unverified_claim and missing tier when no keyword proof exists", () => {
    const rawCv = "Built marketing landing pages in HTML and CSS.";
    const result = enforceEvidenceGrounding({
      rawCvText: rawCv,
      criterion: SEED_ROLES[0].criteria[1], // PostgreSQL / Supabase
      proposedTier: "verified",
      proposedQuote: "Managed petabyte-scale PostgreSQL clusters on Supabase with RLS.",
      detectedYears: 5,
      rationaleEn: "Strong database skills.",
      rationaleRo: "Cunoștințe solide de baze de date.",
    });

    expect(result.verificationStatus).toBe("unverified_claim");
    expect(result.tier).toBe("missing");
    expect(result.evidenceQuote).toBeNull();
    expect(result.gapFlag).toBe(true);
  });

  it("caps criterion tier to partial when detectedYears is below minYears", () => {
    const rawCv = "2 years building TypeScript and Next.js applications.";
    const result = enforceEvidenceGrounding({
      rawCvText: rawCv,
      criterion: SEED_ROLES[0].criteria[0], // minYears: 3
      proposedTier: "verified",
      proposedQuote: "2 years building TypeScript and Next.js applications.",
      detectedYears: 2,
      rationaleEn: "TypeScript and Next.js confirmed.",
      rationaleRo: "TypeScript și Next.js confirmate.",
    });

    expect(result.verificationStatus).toBe("verified_quote");
    expect(result.tier).toBe("partial");
    expect(result.gapFlag).toBe(true);
  });
});

describe("rubric scoring and leaderboard", () => {
  it("guards against empty rubric division by zero", () => {
    const summary = computeWeightedRubricScore([]);
    expect(summary.weightedScore).toBe(0);
    expect(summary.mustHavePassed).toBe(false);
    expect(summary.recommendedStatus).toBe("MISSING_MUST_HAVE");
  });

  it("flags MISSING_MUST_HAVE even when nice-to-have weights produce a high percentage", () => {
    const summary = computeWeightedRubricScore([
      {
        criterionId: "c1",
        label: "TypeScript",
        labelRo: "TypeScript",
        category: "must_have",
        weight: 2,
        tier: "missing",
        verificationStatus: "missing",
        evidenceQuote: null,
        matchStart: null,
        matchEnd: null,
        rationaleEn: "",
        rationaleRo: "",
        detectedYears: null,
        gapFlag: true,
      },
      {
        criterionId: "c2",
        label: "CI/CD",
        labelRo: "CI/CD",
        category: "nice_to_have",
        weight: 10,
        tier: "verified",
        verificationStatus: "verified_quote",
        evidenceQuote: "GitHub Actions",
        matchStart: 0,
        matchEnd: 14,
        rationaleEn: "",
        rationaleRo: "",
        detectedYears: 3,
        gapFlag: false,
      },
    ]);

    expect(summary.weightedScore).toBe(83.3);
    expect(summary.mustHavePassed).toBe(false);
    expect(summary.recommendedStatus).toBe("MISSING_MUST_HAVE");
  });

  it("ranks Must-Have passing candidates above MISSING_MUST_HAVE regardless of raw percentage", () => {
    const seed = createSeedState();
    const passLower = { ...seed.candidates[0], id: "pass", weightedScore: 65, mustHavePassed: true };
    const failHigher = { ...seed.candidates[1], id: "fail", weightedScore: 88, mustHavePassed: false };
    const sorted = sortCandidatesLeaderboard([failHigher, passLower]);
    expect(sorted[0].id).toBe("pass");
    expect(sorted[1].id).toBe("fail");
  });

  it("generates gap-targeted technical interview questions without mid-word quote cuts", () => {
    const seed = createSeedState();
    const irina = seed.candidates[1];
    const questions = buildGapTargetedQuestions(SEED_ROLES[0], irina.criterionResults);
    expect(questions.length).toBeGreaterThan(0);
    expect(questions[0].severity).toBe("critical_gap");
    expect(questions.every((q) => !q.questionEn.includes('pentru rap")'))).toBe(true);

    const longQuote =
      "Engineered distributed PostgreSQL analytics pipelines with strict schema migrations and comprehensive monitoring across multi-region clusters";
    expect(truncateAtWord("Short verbatim quote", 90)).toBe("Short verbatim quote");
    const truncated = truncateAtWord(longQuote, 90);
    expect(truncated.endsWith("...")).toBe(true);
    expect(truncated.length).toBeLessThanOrEqual(93);
    expect(truncated).not.toContain("compreh...");

    const partialQuestions = buildGapTargetedQuestions(SEED_ROLES[0], [
      {
        ...irina.criterionResults[1],
        tier: "partial",
        evidenceQuote: longQuote,
      },
    ]);
    expect(partialQuestions[0].questionEn).toContain(truncated);
    expect(partialQuestions[0].questionRo).toContain(truncated);
  });

  it("builds HR Autopilot handoff JSON and brief while respecting blind masking", () => {
    const seed = createSeedState();
    const role = SEED_ROLES[0];
    const radu = seed.candidates[0];
    const irina = seed.candidates[1];

    const unmasked = buildHrAutopilotHandoffPayload({
      candidate: radu,
      displayName: radu.fullName,
      isMasked: false,
      role,
      scheduledInterview: seed.scheduledInterviews[0],
      interviewers: seed.interviewers,
    });
    expect(unmasked.fullName).toBe("Radu Gheorghiță");
    expect(unmasked.email).toBe("radu.gheorghita@example.md");
    expect(unmasked.scheduledInterview?.panel).toEqual(["Elena Rusu", "Dan Cojocaru"]);

    const brief = formatHrAutopilotOnboardingBrief(unmasked);
    expect(brief).toContain("Candidate: Radu Gheorghiță");
    expect(brief).toContain("Target Role: Senior Full-Stack TypeScript Engineer");
    expect(brief).toContain("Department: Platform Engineering");

    const masked = buildHrAutopilotHandoffPayload({
      candidate: irina,
      displayName: "Candidate #B",
      isMasked: true,
      role,
      scheduledInterview: null,
      interviewers: seed.interviewers,
    });
    expect(masked.fullName).toBe("Candidate #B");
    expect(masked.email).toBe("[EMAIL REDACTED]");
    expect(masked.blindMasked).toBe(true);
  });
});

describe("blind screening mode", () => {
  it("masks personal identifiers in CV text and anonymizes unshortlisted names", () => {
    const seed = createSeedState();
    const irina = seed.candidates[1];

    expect(getCandidateDisplayName(irina, 1, true)).toBe("Candidate #B");
    expect(getCandidateDisplayName(seed.candidates[0], 0, true)).toBe("Radu Gheorghiță");

    const masked = maskBlindText(
      "Doamna Irina Ceban, Born: 1996, irina.ceban@example.md, +373 60 318 905, Chișinău, https://github.com/irinaceban",
      irina
    );
    expect(masked).not.toContain("Irina");
    expect(masked).not.toContain("Ceban");
    expect(masked).not.toContain("irina.ceban@example.md");
    expect(masked).not.toContain("318 905");
    expect(masked).not.toContain("1996");
    expect(masked).toContain("[EMAIL REDACTED]");
    expect(masked).toContain("[PROFILE REDACTED]");
  });
});

describe("interview slot finder and RFC-5545 ICS", () => {
  it("detects Moldova movable and fixed holidays", () => {
    expect(getPublicHoliday("2026-04-13")?.nameEn).toBe("Orthodox Easter Monday");
    expect(getPublicHoliday("2026-08-27")?.nameEn).toBe("Independence Day");
    expect(getPublicHoliday("2026-12-14")).toBeNull();
  });

  it("finds conflict-free slots excluding interviewer busy intervals and existing scheduled interviews", () => {
    const seed = createSeedState();
    const res = findConflictFreeSlots({
      interviewers: SEED_INTERVIEWERS,
      selectedInterviewerIds: ["int_elena", "int_dan"],
      existingInterviews: seed.scheduledInterviews,
      startDateIso: "2026-12-14",
      durationMinutes: 60,
      businessDaysWindow: 10,
      limit: 3,
    });

    expect(res.slots.length).toBe(3);
    expect(
      res.slots.some((s) => s.startIso === "2026-12-14T10:00:00.000Z")
    ).toBe(false);
  });

  it("reports bottleneck interviewer when panel is fully booked", () => {
    const res = findConflictFreeSlots({
      interviewers: [
        {
          id: "busy_1",
          fullName: "Busy Lead",
          roleTitle: "VP Eng",
          roleTitleRo: "VP Inginerie",
          email: "busy@example.com",
          busyIntervals: [
            {
              startIso: "2026-12-14T00:00:00.000Z",
              endIso: "2026-12-31T23:59:59.000Z",
              label: "All hands",
            },
          ],
        },
      ],
      selectedInterviewerIds: ["busy_1"],
      existingInterviews: [],
      startDateIso: "2026-12-14",
      durationMinutes: 60,
      businessDaysWindow: 5,
      limit: 3,
    });

    expect(res.slots.length).toBe(0);
    expect(res.bottleneckInterviewerName).toBe("Busy Lead");
  });

  it("generates valid RFC-5545 .ics output with CRLF and folded lines", () => {
    const ics = buildInterviewIcs({
      uid: "sched_test_1",
      summary: "Technical Interview - Radu Gheorghita",
      description:
        "Gap probing questions for Senior Full-Stack TypeScript Engineer. Includes verified quote review and PostgreSQL RLS deep-dive.",
      startIso: "2026-12-15T09:00:00.000Z",
      endIso: "2026-12-15T10:00:00.000Z",
      attendees: [
        { name: "Elena Rusu", email: "elena@example.md" },
        { name: "Radu", email: "radu@example.md" },
      ],
    });

    expect(ics).toContain("BEGIN:VCALENDAR\r\n");
    expect(ics).toContain("END:VCALENDAR\r\n");
    expect(ics).toContain("DTSTART:20261215T090000Z");
    for (const line of ics.split("\r\n")) {
      expect(line.length).toBeLessThanOrEqual(75);
    }
  });
});

describe("SSRF protection, pass threshold, and CSV escaping", () => {
  it("rejects private/SSRF webhook targets and accepts public HTTPS endpoints", async () => {
    expect(validatePublicWebhookUrl("http://localhost:3000/hook").ok).toBe(false);
    expect(validatePublicWebhookUrl("http://127.0.0.1/hook").ok).toBe(false);
    expect(validatePublicWebhookUrl("http://169.254.169.254/latest/meta-data").ok).toBe(false);
    expect(validatePublicWebhookUrl("http://2130706433/admin").ok).toBe(false);
    expect(validatePublicWebhookUrl("https://user:pass@example.com/hook").ok).toBe(false);
    expect(validatePublicWebhookUrl("https://hooks.slack.com/services/T000/B000/XXXX").ok).toBe(true);

    const resolvedLocal = await resolveAndVerifyPublicWebhookUrl(
      "http://localhost:3000/hook"
    );
    expect(resolvedLocal.ok).toBe(false);
  });

  it("enforces passScoreThreshold alongside mustHavePassed and recalculates criteria", () => {
    expect(meetsPassThreshold({ mustHavePassed: true, weightedScore: 72 }, 70)).toBe(true);
    expect(meetsPassThreshold({ mustHavePassed: true, weightedScore: 68 }, 70)).toBe(false);
    expect(meetsPassThreshold({ mustHavePassed: false, weightedScore: 90 }, 70)).toBe(false);

    const seed = createSeedState();
    const role = SEED_ROLES[0];
    const irina = seed.candidates[1];
    const adjustedRole = {
      ...role,
      criteria: role.criteria.map((c, idx) =>
        idx === 0 ? { ...c, weight: 10 } : { ...c, weight: 1 }
      ),
    };
    const recalculated = recalculateCandidateForRole(irina, adjustedRole);
    expect(recalculated.weightedScore).not.toBe(irina.weightedScore);
  });

  it("computes next working day default interview start date excluding weekends and holidays", () => {
    // Saturday 2026-12-12 -> Monday 2026-12-14
    const fromSat = getDefaultStartDateIso(new Date("2026-12-12T10:00:00.000Z"));
    expect(fromSat).toBe("2026-12-14");
    // Wednesday 2026-08-26 -> Thursday 2026-08-27 is Moldova Independence Day -> Friday 2026-08-28
    const beforeHoliday = getDefaultStartDateIso(new Date("2026-08-26T10:00:00.000Z"));
    expect(beforeHoliday).toBe("2026-08-28");
  });

  it("escapes CSV formula injection and quotes commas properly", () => {
    expect(escapeCsvCell("=CMD('calc')")).toBe("'=CMD('calc')");
    const csv = buildCsvDocument(["Name", "Note"], [["Radu", "Hello, world"]]);
    expect(csv).toBe('Name,Note\r\nRadu,"Hello, world"\r\n');
  });
});
