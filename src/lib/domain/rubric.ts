import {
  CandidateEvaluation,
  CandidateStatus,
  CriterionEvidence,
  EvidenceTier,
  InterviewQuestion,
  JobRole,
} from "../storage/types";
import {
  enforceEvidenceGrounding,
  findBestKeywordSegment,
  normalizeTextForMatch,
} from "./quote-verifier";

const TIER_VALUE: Record<EvidenceTier, number> = {
  missing: 0,
  partial: 0.5,
  verified: 1.0,
};

export interface RubricScoreSummary {
  weightedScore: number;
  mustHavePassed: boolean;
  missingMustHaves: CriterionEvidence[];
  partialOrUnverified: CriterionEvidence[];
  recommendedStatus: CandidateStatus;
}

/**
 * Computes weighted rubric score (0..100) and evaluates the Must-Have knock-out gate.
 * Any `must_have` criterion with `tier === "missing"` forces `mustHavePassed = false`
 * and `recommendedStatus = "MISSING_MUST_HAVE"`.
 */
export function computeWeightedRubricScore(
  criteriaResults: CriterionEvidence[]
): RubricScoreSummary {
  const totalWeight = criteriaResults.reduce((acc, item) => acc + item.weight, 0);
  if (totalWeight <= 0 || criteriaResults.length === 0) {
    return {
      weightedScore: 0,
      mustHavePassed: false,
      missingMustHaves: [],
      partialOrUnverified: [],
      recommendedStatus: "MISSING_MUST_HAVE",
    };
  }

  const earnedWeight = criteriaResults.reduce(
    (acc, item) => acc + item.weight * TIER_VALUE[item.tier],
    0
  );

  const weightedScore = Math.round((earnedWeight / totalWeight) * 1000) / 10;

  const missingMustHaves = criteriaResults.filter(
    (item) => item.category === "must_have" && item.tier === "missing"
  );
  const mustHavePassed = missingMustHaves.length === 0;

  const partialOrUnverified = criteriaResults.filter(
    (item) =>
      item.tier === "partial" || item.verificationStatus === "unverified_claim"
  );

  const recommendedStatus: CandidateStatus = mustHavePassed
    ? "READY_FOR_REVIEW"
    : "MISSING_MUST_HAVE";

  return {
    weightedScore,
    mustHavePassed,
    missingMustHaves,
    partialOrUnverified,
    recommendedStatus,
  };
}

export function meetsPassThreshold(
  candidate: Pick<CandidateEvaluation, "mustHavePassed" | "weightedScore">,
  passScoreThreshold: number
): boolean {
  return candidate.mustHavePassed && candidate.weightedScore >= passScoreThreshold;
}

/**
 * Generates targeted bilingual technical interview questions directly from missing
 * must-haves, unverified claims, and partial-evidence criteria.
 */
/**
 * Truncates text at the last word boundary at or before maxChars,
 * appending "..." only when text was shortened.
 */
export function truncateAtWord(text: string, maxChars = 90): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxChars) return trimmed;
  const slice = trimmed.slice(0, maxChars);
  const lastSpace = slice.lastIndexOf(" ");
  const clean =
    lastSpace >= Math.floor(maxChars * 0.4)
      ? slice.slice(0, lastSpace).trimEnd()
      : slice.trimEnd();
  return `${clean}...`;
}

export function buildGapTargetedQuestions(
  role: JobRole,
  criteriaResults: CriterionEvidence[]
): InterviewQuestion[] {
  const questions: InterviewQuestion[] = [];
  const prioritized = [...criteriaResults].sort((a, b) => {
    const scoreA =
      (a.verificationStatus === "unverified_claim" ? 30 : 0) +
      (a.tier === "missing" ? 20 : a.tier === "partial" ? 10 : 0) +
      (a.category === "must_have" ? 15 : 0) +
      a.weight;
    const scoreB =
      (b.verificationStatus === "unverified_claim" ? 30 : 0) +
      (b.tier === "missing" ? 20 : b.tier === "partial" ? 10 : 0) +
      (b.category === "must_have" ? 15 : 0) +
      b.weight;
    return scoreB - scoreA;
  });

  for (const item of prioritized) {
    if (questions.length >= 5) break;

    if (item.verificationStatus === "unverified_claim") {
      questions.push({
        id: `q_${item.criterionId}`,
        criterionId: item.criterionId,
        severity: "unverified_claim",
        questionEn: `Your CV did not provide direct verbatim proof for ${item.label} in the context of ${role.title}. Walk us through a concrete production deliverable where you owned this.`,
        questionRo: `CV-ul nu conține o dovadă directă pentru ${item.labelRo} în contextul rolului de ${role.titleRo}. Prezintă un livrabil concret din producție în care ai fost responsabil de această zonă.`,
        probingGoalEn: `Verify ungrounded claim on ${item.label} with architectural trade-offs and measurable outcomes.`,
        probingGoalRo: `Verifică afirmația neacoperită pe ${item.labelRo} prin compromisuri tehnice și rezultate măsurabile.`,
      });
      continue;
    }

    if (item.tier === "missing") {
      questions.push({
        id: `q_${item.criterionId}`,
        criterionId: item.criterionId,
        severity: "critical_gap",
        questionEn: `We did not see ${item.label} mentioned in your CV. What adjacent tooling or architecture have you worked with, and how would you close this gap in your first 30 days?`,
        questionRo: `Nu am identificat ${item.labelRo} în CV-ul tău. Cu ce tehnologii sau procese similare ai lucrat și cum ai acoperi acest gol în primele 30 de zile?`,
        probingGoalEn: `Assess transferability and ramp-up risk on missing criterion: ${item.label}.`,
        probingGoalRo: `Evaluează transferabilitatea și riscul de adaptare pentru criteriul lipsă: ${item.labelRo}.`,
      });
      continue;
    }

    if (item.tier === "partial") {
      const quoteSnippet = item.evidenceQuote
        ? truncateAtWord(item.evidenceQuote, 90)
        : "";
      questions.push({
        id: `q_${item.criterionId}`,
        criterionId: item.criterionId,
        severity: "depth_check",
        questionEn: `Regarding ${item.label}${quoteSnippet ? ` ("${quoteSnippet}")` : ""}, what depth of ownership did you have versus team-level support?`,
        questionRo: `Referitor la ${item.labelRo}${quoteSnippet ? ` ("${quoteSnippet}")` : ""}, care a fost nivelul tău direct de responsabilitate față de contribuția echipei?`,
        probingGoalEn: `Probe depth and duration beyond partial CV signal for ${item.label}.`,
        probingGoalRo: `Verifică profunzimea și durata reală dincolo de semnalul parțial din CV pentru ${item.labelRo}.`,
      });
    }
  }

  if (questions.length === 0 && criteriaResults.length > 0) {
    const topCriterion = [...criteriaResults].sort((a, b) => b.weight - a.weight)[0];
    questions.push({
      id: `q_${topCriterion.criterionId}_deep`,
      criterionId: topCriterion.criterionId,
      severity: "depth_check",
      questionEn: `Your CV highlights ${topCriterion.label}. Describe the hardest failure mode or edge case you solved in that area and how you validated the fix.`,
      questionRo: `CV-ul tău evidențiază ${topCriterion.labelRo}. Descrie cel mai dificil incident sau caz limită rezolvat în această zonă și cum ai validat soluția.`,
      probingGoalEn: `Stress-test production mastery on top weighted criterion (${topCriterion.label}).`,
      probingGoalRo: `Testează stăpânirea practică pentru criteriul principal (${topCriterion.labelRo}).`,
    });
  }

  return questions;
}

/**
 * Re-evaluates an already screened candidate against an updated JobRole rubric
 * (updating weights, categories, minYears, and matching any newly added criteria).
 */
export function recalculateCandidateForRole(
  candidate: CandidateEvaluation,
  role: JobRole
): CandidateEvaluation {
  const existingById = new Map(
    candidate.criterionResults.map((item) => [item.criterionId, item])
  );

  const nextResults: CriterionEvidence[] = role.criteria.map((criterion) => {
    const prev = existingById.get(criterion.id);
    if (prev) {
      return enforceEvidenceGrounding({
        rawCvText: candidate.rawCvText,
        criterion,
        proposedTier: prev.tier,
        proposedQuote: prev.evidenceQuote,
        detectedYears: prev.detectedYears,
        rationaleEn: prev.rationaleEn,
        rationaleRo: prev.rationaleRo,
      });
    }

    const match = findBestKeywordSegment(candidate.rawCvText, criterion);
    if (!match.verified || !match.exactQuote) {
      return enforceEvidenceGrounding({
        rawCvText: candidate.rawCvText,
        criterion,
        proposedTier: "missing",
        proposedQuote: null,
        detectedYears: null,
        rationaleEn: `No explicit evidence found for ${criterion.label}.`,
        rationaleRo: `No explicit evidence found for ${criterion.label}.`,
      });
    }

    const keywords =
      criterion.keywords.length > 0
        ? criterion.keywords
        : criterion.label.split(/[\s,/()+]+/).filter((t) => t.length >= 3);
    const normQuote = normalizeTextForMatch(match.exactQuote);
    const matchedCount = keywords.filter((kw) =>
      normQuote.includes(normalizeTextForMatch(kw))
    ).length;
    const tier: EvidenceTier =
      matchedCount >= 2 || matchedCount / Math.max(1, keywords.length) >= 0.4
        ? "verified"
        : "partial";

    return enforceEvidenceGrounding({
      rawCvText: candidate.rawCvText,
      criterion,
      proposedTier: tier,
      proposedQuote: match.exactQuote,
      detectedYears: candidate.yearsExperience,
      rationaleEn:
        tier === "verified"
          ? `Verified match on ${criterion.label}.`
          : `Partial match found for ${criterion.label}; probe depth in interview.`,
      rationaleRo:
        tier === "verified"
          ? `Verified match on ${criterion.label}.`
          : `Partial match found for ${criterion.label}; probe depth in interview.`,
    });
  });

  const summary = computeWeightedRubricScore(nextResults);
  const nextStatus =
    candidate.decision === "pending"
      ? summary.recommendedStatus
      : candidate.status;

  return {
    ...candidate,
    weightedScore: summary.weightedScore,
    mustHavePassed: summary.mustHavePassed,
    status: nextStatus,
    criterionResults: nextResults,
    interviewQuestions: buildGapTargetedQuestions(role, nextResults),
  };
}

/**
 * Sorts candidates so candidates passing all Must-Haves always rank above
 * `MISSING_MUST_HAVE` candidates, then by weighted score descending.
 */
export function sortCandidatesLeaderboard(
  candidates: CandidateEvaluation[]
): CandidateEvaluation[] {
  return [...candidates].sort((a, b) => {
    if (a.mustHavePassed !== b.mustHavePassed) {
      return a.mustHavePassed ? -1 : 1;
    }
    if (b.weightedScore !== a.weightedScore) {
      return b.weightedScore - a.weightedScore;
    }
    return a.fullName.localeCompare(b.fullName);
  });
}
