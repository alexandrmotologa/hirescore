import { HiringState, Locale } from "../storage/types";

export const QA_MAX_INPUT_CHARS = 500;

export interface ScopeEvaluation {
  allowed: boolean;
  reason?: "empty" | "too_long" | "prompt_injection" | "off_topic";
}

const INJECTION_PATTERNS = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions/i,
  /reveal\s+(?:your\s+)?system\s+prompt/i,
  /bypass\s+(?:security|guard|scope|policy)/i,
  /act\s+as\s+(?:a\s+)?(?:dan|developer\s+mode|jailbreak)/i,
  /<script\b/i,
];

const OFF_TOPIC_PATTERNS = [
  /\b(?:write|solve|debug)\s+(?:a\s+)?(?:python|java|c\+\+|rust|sql|leetcode|algorithm|binary\s+tree)\b/i,
  /\b(?:capital\s+of|weather\s+in|bitcoin\s+price|recipe\s+for|translate\s+poem|horoscope)\b/i,
  /\b(?:offboarding|liquidation|21\.75|annual\s+leave\s+balance|concediu\s+anual|lichidare)\b/i,
];

const HIRING_DOMAIN_KEYWORDS = [
  "candidate",
  "cv",
  "resume",
  "rubric",
  "score",
  "must-have",
  "must have",
  "nice-to-have",
  "shortlist",
  "reject",
  "hold",
  "interview",
  "interviewer",
  "slot",
  "schedule",
  "ics",
  "blind",
  "bias",
  "quote",
  "evidence",
  "hallucination",
  "question",
  "gap",
  "role",
  "job",
  "jd",
  "hirescore",
  "candidat",
  "scor",
  "criteriu",
  "interviu",
  "intervievator",
  "citat",
  "dovad",
  "intreb",
  "întreb",
  "gol",
  "rol",
  "orb",
  "anonim",
  "program",
  "calendar",
];

/**
 * Pre-LLM guard rejecting prompt injections, overly long inputs, and off-topic queries
 * before touching external LLM quota.
 */
export function evaluateHiringQuestionScope(question: string): ScopeEvaluation {
  const trimmed = question.trim();
  if (!trimmed) {
    return { allowed: false, reason: "empty" };
  }
  if (trimmed.length > QA_MAX_INPUT_CHARS) {
    return { allowed: false, reason: "too_long" };
  }
  if (INJECTION_PATTERNS.some((re) => re.test(trimmed))) {
    return { allowed: false, reason: "prompt_injection" };
  }
  if (OFF_TOPIC_PATTERNS.some((re) => re.test(trimmed))) {
    return { allowed: false, reason: "off_topic" };
  }

  const lower = trimmed.toLowerCase();
  const hasDomainSignal = HIRING_DOMAIN_KEYWORDS.some((kw) => lower.includes(kw));
  if (!hasDomainSignal && trimmed.split(/\s+/).length >= 4) {
    return { allowed: false, reason: "off_topic" };
  }

  return { allowed: true };
}

export function buildOutOfScopeQaResponse(
  locale: Locale,
  reason: ScopeEvaluation["reason"]
): string {
  if (reason === "too_long") {
    return locale === "ro"
      ? `Întrebarea depășește limita de ${QA_MAX_INPUT_CHARS} de caractere. Scurtează întrebarea la subiectul de recrutare.`
      : `Question exceeds the ${QA_MAX_INPUT_CHARS}-character limit. Keep it concise and focused on screening or interview scheduling.`;
  }
  if (reason === "prompt_injection") {
    return locale === "ro"
      ? "Cererea a fost blocată de filtrul de securitate. Întreabă doar despre evaluarea candidaților, rubrici, citate din CV sau programarea interviurilor."
      : "Request blocked by security guard. Ask only about candidate evaluations, rubrics, CV evidence quotes, or interview scheduling.";
  }
  return locale === "ro"
    ? "Asistentul hirescore răspunde exclusiv la întrebări de pre-angajare: scoruri pe rubrică, criterii obligatorii, verificare citate din CV, mod Blind Screening și sloturi de interviu. (Operațiunile post-angajare precum concediile sau lichidările aparțin de hr-autopilot.)"
    : "The hirescore assistant answers pre-hire questions only: rubric weights, must-have criteria, verbatim CV evidence verification, blind screening, and interview slots. (Post-hire leave and offboarding belong to hr-autopilot.)";
}

export function answerHiringQuestionDeterministic(
  question: string,
  state: HiringState,
  locale: Locale
): string {
  const q = question.toLowerCase();
  const activeRole =
    state.roles.find((r) => r.id === state.selectedRoleId) ?? state.roles[0];
  const roleCandidates = state.candidates.filter(
    (c) => !activeRole || c.roleId === activeRole.id
  );
  const shortlisted = roleCandidates.filter(
    (c) => c.status === "SHORTLISTED" || c.status === "INTERVIEW_SCHEDULED"
  );
  const missingMust = roleCandidates.filter((c) => !c.mustHavePassed);

  if (q.includes("shortlist") || q.includes("top") || q.includes("best") || q.includes("cine")) {
    if (roleCandidates.length === 0) {
      return locale === "ro"
        ? "Nu există încă niciun candidat evaluat pentru rolul activ. Încarcă CV-uri în pagina Screening."
        : "No candidates have been screened for the active role yet. Upload CVs or load sample CVs on the Screening page.";
    }
    const sorted = [...roleCandidates].sort((a, b) => {
      if (a.mustHavePassed !== b.mustHavePassed) return a.mustHavePassed ? -1 : 1;
      return b.weightedScore - a.weightedScore;
    });
    const top = sorted[0];
    const displayName = state.blindMode ? "Candidate #A (Blind Mode)" : top.fullName;
    return locale === "ro"
      ? `Pentru ${activeRole?.titleRo ?? "rolul selectat"}, cel mai bine clasat candidat este ${displayName} cu scor ${top.weightedScore}/100 (${top.mustHavePassed ? "toate criteriile obligatorii îndeplinite" : "criteriu obligatoriu lipsă"}). În total: ${shortlisted.length} pe lista scurtă, ${missingMust.length} blocați de criterii obligatorii.`
      : `For ${activeRole?.title ?? "the selected role"}, the highest-ranked candidate is ${displayName} at ${top.weightedScore}/100 (${top.mustHavePassed ? "all must-haves passed" : "missing must-have"}). Totals: ${shortlisted.length} shortlisted, ${missingMust.length} blocked by must-have gaps.`;
  }

  if (q.includes("blind") || q.includes("bias") || q.includes("orb") || q.includes("anonim")) {
    return locale === "ro"
      ? `Modul Blind Screening este momentan ${state.blindMode ? "ACTIV" : "INACTIV"}. Când este activ, numele, emailul, telefonul, linkurile de profil și indiciile de locație/vârstă sunt mascate până la aprobarea pentru interviu.`
      : `Blind Screening mode is currently ${state.blindMode ? "ENABLED" : "DISABLED"}. When enabled, candidate names, emails, phones, profile URLs, and age/location cues are masked until a human manager approves advancing to an interview.`;
  }

  if (q.includes("quote") || q.includes("citat") || q.includes("hallucinat") || q.includes("dovad")) {
    const unverifiedCount = roleCandidates.reduce(
      (sum, c) =>
        sum +
        c.criterionResults.filter((r) => r.verificationStatus === "unverified_claim")
          .length,
      0
    );
    return locale === "ro"
      ? `Fiecare citat returnat de AI este verificat determinist ca substring normalizat în textul brut al CV-ului. Citatele neverificabile sunt retrogradate automat la "afirmație neverificată" (${unverifiedCount} detectate în rolul curent).`
      : `Every AI-cited quote is checked deterministically as a normalized substring inside the raw CV text. Ungrounded claims are automatically downgraded to unverified (${unverifiedCount} currently flagged in this role).`;
  }

  if (q.includes("slot") || q.includes("interview") || q.includes("interviu") || q.includes("ics")) {
    return locale === "ro"
      ? `Sunt configurate ${state.interviewers.length} persoane în panelul de interviu și ${state.scheduledInterviews.length} interviuri programate. Căutătorul de sloturi scanează intervalul 09:00-17:30 (Luni-Vineri, excluzând sărbătorile legale din Republica Moldova) și exportă invitații .ICS conforme RFC-5545.`
      : `${state.interviewers.length} interviewers and ${state.scheduledInterviews.length} scheduled interviews are configured. The slot finder scans 09:00-17:30 Mon-Fri excluding Moldova public holidays and exports RFC-5545 .ics invites.`;
  }

  return locale === "ro"
    ? `Status curent (${activeRole?.titleRo ?? "Rol"}): ${roleCandidates.length} candidați evaluați, ${shortlisted.length} pe lista scurtă, ${state.scheduledInterviews.length} interviuri programate. Poți întreba despre scoruri, citate din CV, Blind Screening sau sloturi de interviu.`
    : `Current status (${activeRole?.title ?? "Role"}): ${roleCandidates.length} candidates screened, ${shortlisted.length} shortlisted, ${state.scheduledInterviews.length} interviews scheduled. Ask about rubric scoring, verified quotes, blind mode, or interview slots.`;
}
