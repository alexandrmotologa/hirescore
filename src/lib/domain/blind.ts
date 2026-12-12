import { CandidateEvaluation, Locale } from "../storage/types";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/**
 * Returns deterministic anonymized candidate label (e.g. Candidate #A / Candidat #A)
 * when blind screening is active and the candidate has not yet been shortlisted/scheduled.
 */
export function getCandidateDisplayName(
  candidate: CandidateEvaluation,
  indexInRole: number,
  blindMode: boolean,
  locale: Locale
): string {
  const isRevealed =
    !blindMode ||
    candidate.decision === "shortlist" ||
    candidate.status === "SHORTLISTED" ||
    candidate.status === "INTERVIEW_SCHEDULED";

  if (isRevealed) {
    return candidate.fullName;
  }

  const code =
    indexInRole < ALPHABET.length
      ? ALPHABET[indexInRole]
      : `${ALPHABET[Math.floor(indexInRole / ALPHABET.length) - 1]}${ALPHABET[indexInRole % ALPHABET.length]}`;

  return locale === "ro" ? `Candidat #${code}` : `Candidate #${code}`;
}

export function isCandidateMasked(
  candidate: CandidateEvaluation,
  blindMode: boolean
): boolean {
  if (!blindMode) return false;
  return (
    candidate.decision !== "shortlist" &&
    candidate.status !== "SHORTLISTED" &&
    candidate.status !== "INTERVIEW_SCHEDULED"
  );
}

/**
 * Masks personal identifiers (name tokens, email, phone, URLs, DOB/age markers,
 * honorifics, and location cues) inside CV text and quotes during Blind Screening.
 */
export function maskBlindText(
  text: string,
  candidate: Pick<CandidateEvaluation, "fullName" | "email" | "phone" | "location">
): string {
  if (!text) return text;
  let masked = text;

  if (candidate.email) {
    const escapedEmail = candidate.email.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    masked = masked.replace(new RegExp(escapedEmail, "gi"), "[EMAIL REDACTED]");
  }
  masked = masked.replace(
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
    "[EMAIL REDACTED]"
  );

  if (candidate.phone && candidate.phone.trim().length >= 5) {
    const escapedPhone = candidate.phone.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    masked = masked.replace(new RegExp(escapedPhone, "g"), "[PHONE REDACTED]");
  }
  masked = masked.replace(
    /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?){2,4}\d{2,4}/g,
    (match) => (match.replace(/\D/g, "").length >= 8 ? "[PHONE REDACTED]" : match)
  );

  // Mask LinkedIn/GitHub personal handle URLs
  masked = masked.replace(
    /https?:\/\/(?:www\.)?(?:linkedin\.com\/in|github\.com)\/[a-zA-Z0-9._-]+/gi,
    "[PROFILE REDACTED]"
  );

  // Mask candidate name parts (>= 3 chars)
  const nameTokens = candidate.fullName
    .split(/[\s-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3);

  for (const token of nameTokens) {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    masked = masked.replace(new RegExp(`\\b${escaped}\\b`, "gi"), "[NAME REDACTED]");
  }

  // Mask location if provided
  if (candidate.location && candidate.location.trim().length >= 3) {
    const locTokens = candidate.location
      .split(/[,/]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 3);
    for (const loc of locTokens) {
      const escaped = loc.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      masked = masked.replace(new RegExp(`\\b${escaped}\\b`, "gi"), "[LOCATION REDACTED]");
    }
  }

  // Mask age / birth year / gender honorifics
  masked = masked.replace(
    /\b(?:age|varsta|vârsta|born|născut|nascut|dob|data nașterii)[:\s]*\d{1,4}(?:[./-]\d{1,2}[./-]\d{2,4})?/gi,
    "[AGE/DOB REDACTED]"
  );
  masked = masked.replace(/\b(?:Mr\.|Mrs\.|Ms\.|Domnul|Doamna|Dl\.|Dna\.)\s+/gi, "");

  return masked;
}
