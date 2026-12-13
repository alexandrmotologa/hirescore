import {
  enforceEvidenceGrounding,
  findBestKeywordSegment,
  normalizeTextForMatch,
} from "../domain/quote-verifier";
import {
  buildGapTargetedQuestions,
  computeWeightedRubricScore,
} from "../domain/rubric";
import {
  CandidateEvaluation,
  CriterionEvidence,
  JobRole,
  ParsedCvProfile,
} from "../storage/types";

function detectCvLanguage(text: string): "en" | "ro" | "ru" {
  const cyrillicMatches = text.match(/[\u0400-\u04FF]/g) ?? [];
  if (cyrillicMatches.length / Math.max(1, text.length) > 0.08) {
    return "ru";
  }
  const roSignals = [
    "experiență",
    "experienta",
    "dezvoltare",
    "proiecte",
    "educație",
    "educatie",
    "competențe",
    "competente",
    "ani",
    "chișinău",
    "bază de date",
  ];
  const lower = normalizeTextForMatch(text);
  const roHits = roSignals.filter((sig) => lower.includes(normalizeTextForMatch(sig))).length;
  if (roHits >= 2) return "ro";
  return "en";
}

export function extractYearsExperience(text: string): number {
  const explicitMatch = text.match(
    /\b(\d{1,2}(?:[.,]\d)?)\s*\+?\s*(?:years|yrs|ani|лет|года)\b/i
  );
  if (explicitMatch) {
    const val = Number(explicitMatch[1].replace(",", "."));
    if (Number.isFinite(val) && val > 0 && val <= 45) return val;
  }

  const currentYear = new Date().getUTCFullYear();
  const rangePattern =
    /\b((?:198\d|199\d|20[0-3]\d))\s*(?:-|–|—|to|până în|до)\s*((?:198\d|199\d|20[0-3]\d)|present|prezent|current|now|настоящее)\b/gi;

  let minStart = Infinity;
  let maxEnd = -Infinity;
  for (const match of text.matchAll(rangePattern)) {
    const startYear = Number(match[1]);
    const endRaw = match[2].toLowerCase();
    const endYear = /^\d{4}$/.test(endRaw)
      ? Math.min(currentYear, Number(endRaw))
      : currentYear;
    if (startYear <= endYear && endYear - startYear <= 40) {
      if (startYear < minStart) minStart = startYear;
      if (endYear > maxEnd) maxEnd = endYear;
    }
  }

  if (Number.isFinite(minStart) && Number.isFinite(maxEnd) && maxEnd >= minStart) {
    return Math.min(25, Math.max(1, maxEnd - minStart));
  }

  return 2;
}

function inferNameFromTextOrFilename(text: string, fileName: string): string {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 3 && l.length <= 60);

  for (const line of lines.slice(0, 5)) {
    if (/@|http|curriculum|resume|cv\b|experien|опыт|summary/i.test(line)) {
      continue;
    }
    const clean = line.replace(/\([^)]*\)/g, "").trim();
    const words = clean.split(/\s+/);
    if (words.length >= 2 && words.length <= 4 && !/\d/.test(clean)) {
      return clean
        .split(/\s+/)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(" ");
    }
  }

  return fileName
    .replace(/\.(pdf|docx|txt|md)$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\b(cv|resume)\b/gi, "")
    .trim() || "Unnamed Candidate";
}

/**
 * Deterministic extractor for CV contact metadata, language, and experience years.
 */
export function parseCvProfileDeterministic(
  rawCvText: string,
  fileName: string
): ParsedCvProfile {
  const emailMatch = rawCvText.match(
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/
  );
  const phoneMatch = rawCvText.match(
    /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?){2,4}\d{2,4}/
  );
  const locMatch = rawCvText.match(
    /\b(Chișinău|Chisinau|Bălți|Balti|Bucharest|București|Iași|Iasi|Cluj|Remote|London|Berlin)\b/i
  );

  const knownSkills = [
    "TypeScript",
    "Next.js",
    "React",
    "PostgreSQL",
    "Supabase",
    "Vitest",
    "Playwright",
    "Docker",
    "Zod",
    "Node.js",
    "Google Ads",
    "Meta Ads",
    "GA4",
    "CRO",
  ];
  const norm = normalizeTextForMatch(rawCvText);
  const skills = knownSkills.filter((s) =>
    norm.includes(normalizeTextForMatch(s))
  );

  return {
    fullName: inferNameFromTextOrFilename(rawCvText, fileName),
    email: emailMatch ? emailMatch[0] : "",
    phone:
      phoneMatch && phoneMatch[0].replace(/\D/g, "").length >= 8
        ? phoneMatch[0].trim()
        : "",
    location: locMatch ? locMatch[0] : "",
    detectedLanguage: detectCvLanguage(rawCvText),
    yearsExperience: extractYearsExperience(rawCvText),
    skills,
  };
}

/**
 * Deterministic multi-language (EN/RO/RU) criterion matcher and scorer used when
 * no external LLM key is active or rate limits are reached.
 */
export function scoreCandidateDeterministic(params: {
  role: JobRole;
  rawCvText: string;
  fileName: string;
  profile?: ParsedCvProfile;
}): Omit<
  CandidateEvaluation,
  "id" | "decision" | "decisionNote" | "decidedBy" | "decidedAt" | "screenedAt"
> {
  const { role, rawCvText, fileName } = params;
  const profile = params.profile ?? parseCvProfileDeterministic(rawCvText, fileName);

  const criterionResults: CriterionEvidence[] = role.criteria.map((criterion) => {
    const match = findBestKeywordSegment(rawCvText, criterion);
    if (!match.verified || !match.exactQuote) {
      return enforceEvidenceGrounding({
        rawCvText,
        criterion,
        proposedTier: "missing",
        proposedQuote: null,
        detectedYears: null,
        rationaleEn: `No explicit evidence found for ${criterion.label}.`,
        rationaleRo: `Nu a fost găsită dovadă explicită pentru ${criterion.labelRo}.`,
      });
    }

    const keywords =
      criterion.keywords.length > 0
        ? criterion.keywords
        : criterion.label.split(/[\s,/()+]+/).filter((t) => t.length >= 3);
    const normQuote = normalizeTextForMatch(match.exactQuote);
    const matchedKeywords = keywords.filter((kw) =>
      normQuote.includes(normalizeTextForMatch(kw))
    );
    const ratio = matchedKeywords.length / Math.max(1, keywords.length);

    const yearMatch = match.exactQuote.match(/\b(\d{1,2}(?:[.,]\d)?)\s*(?:years|yrs|ani|лет)\b/i);
    const segmentYears = yearMatch
      ? Number(yearMatch[1].replace(",", "."))
      : profile.yearsExperience;

    const proposedTier = ratio >= 0.4 || matchedKeywords.length >= 2 ? "verified" : "partial";

    return enforceEvidenceGrounding({
      rawCvText,
      criterion,
      proposedTier,
      proposedQuote: match.exactQuote,
      detectedYears: segmentYears,
      rationaleEn:
        proposedTier === "verified"
          ? `Verified match on ${matchedKeywords.join(", ") || criterion.label}.`
          : `Partial match found (${matchedKeywords.join(", ") || criterion.label}); probe depth in interview.`,
      rationaleRo:
        proposedTier === "verified"
          ? `Potrivire verificată pe ${matchedKeywords.join(", ") || criterion.labelRo}.`
          : `Potrivire parțială identificată (${matchedKeywords.join(", ") || criterion.labelRo}); necesită aprofundare în interviu.`,
    });
  });

  const summary = computeWeightedRubricScore(criterionResults);
  const interviewQuestions = buildGapTargetedQuestions(role, criterionResults);

  return {
    roleId: role.id,
    fullName: profile.fullName,
    email: profile.email,
    phone: profile.phone,
    location: profile.location,
    fileName,
    detectedLanguage: profile.detectedLanguage,
    rawCvText,
    yearsExperience: profile.yearsExperience,
    weightedScore: summary.weightedScore,
    mustHavePassed: summary.mustHavePassed,
    status: summary.recommendedStatus,
    criterionResults,
    interviewQuestions,
    engineUsed: "deterministic-fallback",
  };
}
