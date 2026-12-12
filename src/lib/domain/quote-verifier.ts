import {
  CriterionEvidence,
  EvidenceTier,
  RubricCriterion,
  VerificationStatus,
} from "../storage/types";

export interface VerifiedQuoteMatch {
  verified: boolean;
  exactQuote: string | null;
  matchStart: number | null;
  matchEnd: number | null;
}

interface NormalizedIndexMap {
  normalized: string;
  sourceIndices: number[];
}

function normalizeCharForMatch(ch: string): string {
  // Unify Romanian cedilla variants (ş/ţ) with comma-below (ș/ț), ligatures, and fancy dashes/quotes
  switch (ch) {
    case "\u015F": // ş
      return "ș";
    case "\u015E": // Ş
      return "ș";
    case "\u0163": // ţ
      return "ț";
    case "\u0162": // Ţ
      return "ț";
    case "\u201C":
    case "\u201D":
    case "\u201E":
    case "\u00AB":
    case "\u00BB":
      return '"';
    case "\u2018":
    case "\u2019":
    case "\u201A":
      return "'";
    case "\u2013":
    case "\u2014":
    case "\u2212":
      return "-";
    default:
      return ch.normalize("NFKC").toLowerCase();
  }
}

/**
 * Builds a normalized string alongside a parallel array mapping every normalized
 * character index back to its original character offset in `rawText`.
 */
export function buildNormalizedWithMap(rawText: string): NormalizedIndexMap {
  const chars: string[] = [];
  const sourceIndices: number[] = [];
  let prevWasSpace = true;

  for (let i = 0; i < rawText.length; i++) {
    const rawChar = rawText[i];
    // Handle PDF line-wrap soft hyphens (word-\ncontinuation) by skipping hyphen + newline
    if (
      rawChar === "-" &&
      i > 0 &&
      /[a-zA-Z\u0100-\u024F\u0400-\u04FF]/.test(rawText[i - 1]) &&
      (rawText[i + 1] === "\n" ||
        (rawText[i + 1] === "\r" && rawText[i + 2] === "\n"))
    ) {
      i += rawText[i + 1] === "\r" ? 2 : 1;
      continue;
    }

    if (/\s/.test(rawChar)) {
      if (!prevWasSpace) {
        chars.push(" ");
        sourceIndices.push(i);
        prevWasSpace = true;
      }
      continue;
    }

    prevWasSpace = false;
    const mapped = normalizeCharForMatch(rawChar);
    for (let k = 0; k < mapped.length; k++) {
      chars.push(mapped[k]);
      sourceIndices.push(i);
    }
  }

  // Trim trailing collapsed space if present
  if (chars.length > 0 && chars[chars.length - 1] === " ") {
    chars.pop();
    sourceIndices.pop();
  }

  return {
    normalized: chars.join(""),
    sourceIndices,
  };
}

export function normalizeTextForMatch(text: string): string {
  return buildNormalizedWithMap(text).normalized;
}

/**
 * Verifies that `proposedQuote` is a real substring of `rawCvText` after
 * Unicode, diacritic, and whitespace normalization, and returns the exact
 * verbatim slice and character range in `rawCvText`.
 */
export function verifyVerbatimQuote(
  rawCvText: string,
  proposedQuote: string | null | undefined
): VerifiedQuoteMatch {
  if (!proposedQuote || !rawCvText) {
    return { verified: false, exactQuote: null, matchStart: null, matchEnd: null };
  }

  const trimmedQuote = proposedQuote.trim().replace(/^["'`]+|["'`]+$/g, "");
  const normalizedQuote = normalizeTextForMatch(trimmedQuote);
  if (normalizedQuote.length < 4) {
    return { verified: false, exactQuote: null, matchStart: null, matchEnd: null };
  }

  const cvMap = buildNormalizedWithMap(rawCvText);
  const idx = cvMap.normalized.indexOf(normalizedQuote);
  if (idx === -1) {
    return { verified: false, exactQuote: null, matchStart: null, matchEnd: null };
  }

  const startOffset = cvMap.sourceIndices[idx];
  const lastNormIdx = idx + normalizedQuote.length - 1;
  const endOffset = (cvMap.sourceIndices[lastNormIdx] ?? startOffset) + 1;
  const exactQuote = rawCvText.slice(startOffset, endOffset).trim();

  return {
    verified: true,
    exactQuote,
    matchStart: startOffset,
    matchEnd: endOffset,
  };
}

/**
 * Splits raw CV text into candidate sentences/bullet lines with their exact
 * start and end offsets so deterministic keyword verification yields exact quotes.
 */
export function splitCvSegments(
  rawCvText: string
): Array<{ text: string; start: number; end: number }> {
  const segments: Array<{ text: string; start: number; end: number }> = [];
  const lines = rawCvText.split(/\r?\n/);
  let cursor = 0;

  for (const line of lines) {
    const lineStart = rawCvText.indexOf(line, cursor);
    const baseStart = lineStart >= 0 ? lineStart : cursor;
    const trimmed = line.trim();
    if (trimmed.length >= 6) {
      // Also split long lines on sentence punctuation when clear
      const parts = line.split(/(?<=[.;!?])\s+(?=[A-Z\u0100-\u024F\u0400-\u04FF0-9])/);
      let subCursor = 0;
      for (const part of parts) {
        const cleanPart = part.trim();
        if (cleanPart.length >= 4) {
          const relIdx = line.indexOf(cleanPart, subCursor);
          const absStart = baseStart + (relIdx >= 0 ? relIdx : subCursor);
          const absEnd = absStart + cleanPart.length;
          segments.push({ text: cleanPart, start: absStart, end: absEnd });
          subCursor = (relIdx >= 0 ? relIdx : subCursor) + cleanPart.length;
        }
      }
    }
    cursor = baseStart + line.length;
  }

  return segments;
}

/**
 * Finds the highest-relevance verbatim CV segment matching criterion keywords.
 */
export function findBestKeywordSegment(
  rawCvText: string,
  criterion: RubricCriterion
): VerifiedQuoteMatch {
  const keywords =
    criterion.keywords.length > 0
      ? criterion.keywords
      : criterion.label
          .split(/[\s,/()+]+/)
          .filter((token) => token.length >= 3);

  const normalizedKeywords = keywords
    .map((kw) => normalizeTextForMatch(kw))
    .filter((kw) => kw.length >= 2);

  if (normalizedKeywords.length === 0) {
    return { verified: false, exactQuote: null, matchStart: null, matchEnd: null };
  }

  const segments = splitCvSegments(rawCvText);
  let bestSegment: { text: string; start: number; end: number } | null = null;
  let bestScore = 0;

  for (const seg of segments) {
    const normSeg = normalizeTextForMatch(seg.text);
    let hits = 0;
    for (const kw of normalizedKeywords) {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      // Use boundary-aware regex for short alphanumeric tokens so "go" does not match "good"
      const pattern =
        kw.length <= 3 && /^[a-z0-9]+$/.test(kw)
          ? new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`)
          : new RegExp(escaped);
      if (pattern.test(normSeg)) {
        hits += 1;
      }
    }
    if (hits > bestScore) {
      bestScore = hits;
      bestSegment = seg;
    }
  }

  if (!bestSegment || bestScore === 0) {
    return { verified: false, exactQuote: null, matchStart: null, matchEnd: null };
  }

  return {
    verified: true,
    exactQuote: bestSegment.text,
    matchStart: bestSegment.start,
    matchEnd: bestSegment.end,
  };
}

/**
 * Anti-hallucination gate: verifies an AI-proposed criterion evaluation against the raw CV text.
 * If the proposed quote is not an exact normalized substring, attempts deterministic recovery
 * using criterion keywords; if still ungrounded, downgrades to `unverified_claim` and tier `missing`.
 */
export function enforceEvidenceGrounding(params: {
  rawCvText: string;
  criterion: RubricCriterion;
  proposedTier: EvidenceTier;
  proposedQuote: string | null | undefined;
  detectedYears: number | null;
  rationaleEn: string;
  rationaleRo: string;
}): CriterionEvidence {
  const {
    rawCvText,
    criterion,
    proposedTier,
    proposedQuote,
    detectedYears,
    rationaleEn,
    rationaleRo,
  } = params;

  if (proposedTier === "missing") {
    return {
      criterionId: criterion.id,
      label: criterion.label,
      labelRo: criterion.labelRo,
      category: criterion.category,
      weight: criterion.weight,
      tier: "missing",
      verificationStatus: "missing",
      evidenceQuote: null,
      matchStart: null,
      matchEnd: null,
      rationaleEn,
      rationaleRo,
      detectedYears: null,
      gapFlag: true,
    };
  }

  const directMatch = verifyVerbatimQuote(rawCvText, proposedQuote);
  if (directMatch.verified && directMatch.exactQuote) {
    const yearsShortfall =
      typeof criterion.minYears === "number" &&
      criterion.minYears > 0 &&
      typeof detectedYears === "number" &&
      detectedYears < criterion.minYears;

    const finalTier: EvidenceTier = yearsShortfall ? "partial" : proposedTier;
    const verificationStatus: VerificationStatus = "verified_quote";

    return {
      criterionId: criterion.id,
      label: criterion.label,
      labelRo: criterion.labelRo,
      category: criterion.category,
      weight: criterion.weight,
      tier: finalTier,
      verificationStatus,
      evidenceQuote: directMatch.exactQuote,
      matchStart: directMatch.matchStart,
      matchEnd: directMatch.matchEnd,
      rationaleEn: yearsShortfall
        ? `${rationaleEn} (${detectedYears} yrs found vs. ${criterion.minYears} yrs required)`
        : rationaleEn,
      rationaleRo: yearsShortfall
        ? `${rationaleRo} (${detectedYears} ani identificați față de ${criterion.minYears} ani ceruți)`
        : rationaleRo,
      detectedYears,
      gapFlag: finalTier !== "verified",
    };
  }

  // Attempt deterministic recovery if LLM paraphrased a real CV line
  const recovered = findBestKeywordSegment(rawCvText, criterion);
  if (recovered.verified && recovered.exactQuote) {
    const yearsShortfall =
      typeof criterion.minYears === "number" &&
      criterion.minYears > 0 &&
      typeof detectedYears === "number" &&
      detectedYears < criterion.minYears;
    const finalTier: EvidenceTier = yearsShortfall ? "partial" : proposedTier;

    return {
      criterionId: criterion.id,
      label: criterion.label,
      labelRo: criterion.labelRo,
      category: criterion.category,
      weight: criterion.weight,
      tier: finalTier,
      verificationStatus: "verified_quote",
      evidenceQuote: recovered.exactQuote,
      matchStart: recovered.matchStart,
      matchEnd: recovered.matchEnd,
      rationaleEn: `${rationaleEn} (Grounded to verbatim CV excerpt.)`,
      rationaleRo: `${rationaleRo} (Ancorat pe citat exact din CV.)`,
      detectedYears,
      gapFlag: finalTier !== "verified",
    };
  }

  // Ungrounded claim: downgrade to missing / unverified_claim and flag for interviewer
  return {
    criterionId: criterion.id,
    label: criterion.label,
    labelRo: criterion.labelRo,
    category: criterion.category,
    weight: criterion.weight,
    tier: "missing",
    verificationStatus: "unverified_claim",
    evidenceQuote: null,
    matchStart: null,
    matchEnd: null,
    rationaleEn:
      "AI claim could not be verified as an exact substring in the CV text. Flagged for live interviewer verification.",
    rationaleRo:
      "Afirmația AI nu a putut fi verificată ca citat exact în textul CV-ului. Marcată pentru verificare în interviu.",
    detectedYears: null,
    gapFlag: true,
  };
}
