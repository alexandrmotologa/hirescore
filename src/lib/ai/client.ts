import { z } from "zod";
import { enforceEvidenceGrounding } from "../domain/quote-verifier";
import {
  answerHiringQuestionDeterministic,
  buildOutOfScopeQaResponse,
  evaluateHiringQuestionScope,
} from "../domain/qa-assistant";
import {
  buildGapTargetedQuestions,
  computeWeightedRubricScore,
} from "../domain/rubric";
import {
  AiEngineUsed,
  AiNoticeReason,
  AiProviderChoice,
  CandidateEvaluation,
  EvidenceTierSchema,
  HiringState,
  JobRole,
  Locale,
  ParsedCvProfile,
} from "../storage/types";
import {
  parseCvProfileDeterministic,
  scoreCandidateDeterministic,
} from "./fallback";
import { consumeAiRateLimit, RateLimitInfo } from "./rate-limit";

export interface AiRuntimeConfig {
  provider?: AiProviderChoice;
  apiKey?: string;
  model?: string;
  clientIpHash?: string;
}

interface ResolvedProvider {
  engine: Exclude<AiEngineUsed, "deterministic-fallback">;
  apiKey: string;
  model: string;
  usingServerKey: boolean;
}

const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash-lite";

function resolveProvider(config?: AiRuntimeConfig): ResolvedProvider | null {
  const preferred =
    config?.provider && config.provider !== "auto"
      ? config.provider
      : ((process.env.HIRESCORE_AI_PROVIDER as AiProviderChoice | undefined) ?? "auto");

  if (preferred === "deterministic") return null;

  const userKey = config?.apiKey?.trim();
  if (userKey && preferred !== "auto") {
    return {
      engine: preferred,
      apiKey: userKey,
      model:
        config?.model?.trim() ||
        (preferred === "openai"
          ? "gpt-4o-mini"
          : preferred === "anthropic"
            ? "claude-3-5-haiku-latest"
            : DEFAULT_GEMINI_MODEL),
      usingServerKey: false,
    };
  }

  if (preferred === "gemini" || (preferred === "auto" && process.env.GEMINI_API_KEY)) {
    const key = userKey || process.env.GEMINI_API_KEY;
    if (key) {
      return {
        engine: "gemini",
        apiKey: key,
        model: config?.model?.trim() || DEFAULT_GEMINI_MODEL,
        usingServerKey: !userKey,
      };
    }
  }

  if (preferred === "openai" || (preferred === "auto" && process.env.OPENAI_API_KEY)) {
    const key = userKey || process.env.OPENAI_API_KEY;
    if (key) {
      return {
        engine: "openai",
        apiKey: key,
        model: config?.model?.trim() || "gpt-4o-mini",
        usingServerKey: !userKey,
      };
    }
  }

  if (preferred === "anthropic" || (preferred === "auto" && process.env.ANTHROPIC_API_KEY)) {
    const key = userKey || process.env.ANTHROPIC_API_KEY;
    if (key) {
      return {
        engine: "anthropic",
        apiKey: key,
        model: config?.model?.trim() || "claude-3-5-haiku-latest",
        usingServerKey: !userKey,
      };
    }
  }

  return null;
}

function extractJsonBlock(raw: string): unknown {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw.trim();
  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
  }
  return JSON.parse(candidate);
}

async function callProviderJson(
  resolved: ResolvedProvider,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 14_000);

  try {
    if (resolved.engine === "gemini") {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        resolved.model
      )}:generateContent?key=${encodeURIComponent(resolved.apiKey)}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: "application/json",
          },
        }),
      });
      if (!res.ok) {
        throw new Error(`Gemini error ${res.status}`);
      }
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      return data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    }

    if (resolved.engine === "openai") {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${resolved.apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: resolved.model,
          temperature: 0.1,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
      });
      if (!res.ok) {
        throw new Error(`OpenAI error ${res.status}`);
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      return data.choices?.[0]?.message?.content ?? "";
    }

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": resolved.apiKey,
        "anthropic-version": "2023-06-01",
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: resolved.model,
        max_tokens: 1800,
        temperature: 0.1,
        system: systemPrompt,
        messages: [{ role: "user", content: userPrompt }],
      }),
    });
    if (!res.ok) {
      throw new Error(`Anthropic error ${res.status}`);
    }
    const data = (await res.json()) as {
      content?: Array<{ text?: string }>;
    };
    return data.content?.[0]?.text ?? "";
  } finally {
    clearTimeout(timeout);
  }
}

const LlmCriterionDecisionSchema = z.object({
  criterionId: z.string(),
  tier: EvidenceTierSchema,
  evidenceQuote: z.string().nullable().optional(),
  detectedYears: z.number().nullable().optional(),
  rationaleEn: z.string().min(3).max(400),
  rationaleRo: z.string().min(3).max(400),
});

const LlmScoringPayloadSchema = z.object({
  fullName: z.string().min(1).max(160).optional(),
  email: z.string().max(160).optional(),
  phone: z.string().max(60).optional(),
  location: z.string().max(120).optional(),
  detectedLanguage: z.enum(["en", "ro", "ru"]).optional(),
  yearsExperience: z.number().min(0).max(50).optional(),
  criteria: z.array(LlmCriterionDecisionSchema),
});

export async function scoreCandidateWithAi(params: {
  role: JobRole;
  rawCvText: string;
  fileName: string;
  profile?: ParsedCvProfile;
  config?: AiRuntimeConfig;
}): Promise<{
  evaluation: Omit<
    CandidateEvaluation,
    "id" | "decision" | "decisionNote" | "decidedBy" | "decidedAt" | "screenedAt"
  >;
  engineUsed: AiEngineUsed;
  noticeReason: AiNoticeReason;
  rateLimit?: RateLimitInfo;
}> {
  const { role, rawCvText, fileName, config } = params;
  const baseProfile =
    params.profile ?? parseCvProfileDeterministic(rawCvText, fileName);

  const resolved = resolveProvider(config);
  if (!resolved) {
    return {
      evaluation: scoreCandidateDeterministic({
        role,
        rawCvText,
        fileName,
        profile: baseProfile,
      }),
      engineUsed: "deterministic-fallback",
      noticeReason: "no_key",
    };
  }

  let rateLimit: RateLimitInfo | undefined;
  if (resolved.usingServerKey && config?.clientIpHash) {
    rateLimit = await consumeAiRateLimit(config.clientIpHash);
    if (!rateLimit.allowed) {
      return {
        evaluation: scoreCandidateDeterministic({
          role,
          rawCvText,
          fileName,
          profile: baseProfile,
        }),
        engineUsed: "deterministic-fallback",
        noticeReason: "rate_limited",
        rateLimit,
      };
    }
  }

  const systemPrompt = [
    "You are an evidence-grounded technical recruiter evaluator.",
    "Evaluate the CV strictly against the provided job rubric criteria.",
    "CRITICAL ANTI-HALLUCINATION RULE: For every criterion where tier is 'verified' or 'partial',",
    "you MUST copy an EXACT verbatim substring from the CV text into evidenceQuote in the CV's original language.",
    "Never paraphrase, translate, or invent quotes. If no exact quote exists, set tier to 'missing' and evidenceQuote to null.",
    "Return JSON matching: { fullName, email, phone, location, detectedLanguage ('en'|'ro'|'ru'), yearsExperience, criteria: [{ criterionId, tier ('missing'|'partial'|'verified'), evidenceQuote, detectedYears, rationaleEn, rationaleRo }] }.",
  ].join(" ");

  const userPrompt = JSON.stringify({
    roleTitle: role.title,
    criteria: role.criteria.map((c) => ({
      criterionId: c.id,
      label: c.label,
      category: c.category,
      minYears: c.minYears ?? null,
    })),
    cvText: rawCvText.slice(0, 20000),
  });

  try {
    const rawReply = await callProviderJson(resolved, systemPrompt, userPrompt);
    const parsedJson = extractJsonBlock(rawReply);
    const validated = LlmScoringPayloadSchema.parse(parsedJson);

    const groundedCriteria = role.criteria.map((criterion) => {
      const match = validated.criteria.find((c) => c.criterionId === criterion.id);
      if (!match) {
        return enforceEvidenceGrounding({
          rawCvText,
          criterion,
          proposedTier: "missing",
          proposedQuote: null,
          detectedYears: null,
          rationaleEn: `Criterion ${criterion.label} was not evidenced in CV.`,
          rationaleRo: `Criteriul ${criterion.labelRo} nu a fost evidențiat în CV.`,
        });
      }
      return enforceEvidenceGrounding({
        rawCvText,
        criterion,
        proposedTier: match.tier,
        proposedQuote: match.evidenceQuote ?? null,
        detectedYears: match.detectedYears ?? null,
        rationaleEn: match.rationaleEn,
        rationaleRo: match.rationaleRo,
      });
    });

    const summary = computeWeightedRubricScore(groundedCriteria);
    const interviewQuestions = buildGapTargetedQuestions(role, groundedCriteria);

    return {
      evaluation: {
        roleId: role.id,
        fullName: validated.fullName?.trim() || baseProfile.fullName,
        email: validated.email?.trim() || baseProfile.email,
        phone: validated.phone?.trim() || baseProfile.phone,
        location: validated.location?.trim() || baseProfile.location,
        fileName,
        detectedLanguage: validated.detectedLanguage ?? baseProfile.detectedLanguage,
        rawCvText,
        yearsExperience: validated.yearsExperience ?? baseProfile.yearsExperience,
        weightedScore: summary.weightedScore,
        mustHavePassed: summary.mustHavePassed,
        status: summary.recommendedStatus,
        criterionResults: groundedCriteria,
        interviewQuestions,
        engineUsed: resolved.engine,
      },
      engineUsed: resolved.engine,
      noticeReason: "none",
      rateLimit,
    };
  } catch {
    return {
      evaluation: scoreCandidateDeterministic({
        role,
        rawCvText,
        fileName,
        profile: baseProfile,
      }),
      engineUsed: "deterministic-fallback",
      noticeReason: "provider_error",
      rateLimit,
    };
  }
}

const QaAnswerSchema = z.object({
  answer: z.string().min(3).max(1200),
});

export async function answerHiringQuestionWithAi(params: {
  question: string;
  state: HiringState;
  locale: Locale;
  config?: AiRuntimeConfig;
}): Promise<{
  answer: string;
  engineUsed: AiEngineUsed;
  noticeReason: AiNoticeReason;
  rateLimit?: RateLimitInfo;
}> {
  const { question, state, locale, config } = params;
  const scope = evaluateHiringQuestionScope(question);
  if (!scope.allowed) {
    return {
      answer: buildOutOfScopeQaResponse(locale, scope.reason),
      engineUsed: "deterministic-fallback",
      noticeReason: "out_of_scope",
    };
  }

  const resolved = resolveProvider(config);
  if (!resolved) {
    return {
      answer: answerHiringQuestionDeterministic(question, state, locale),
      engineUsed: "deterministic-fallback",
      noticeReason: "no_key",
    };
  }

  let rateLimit: RateLimitInfo | undefined;
  if (resolved.usingServerKey && config?.clientIpHash) {
    rateLimit = await consumeAiRateLimit(config.clientIpHash);
    if (!rateLimit.allowed) {
      return {
        answer: answerHiringQuestionDeterministic(question, state, locale),
        engineUsed: "deterministic-fallback",
        noticeReason: "rate_limited",
        rateLimit,
      };
    }
  }

  const activeRole =
    state.roles.find((r) => r.id === state.selectedRoleId) ?? state.roles[0];
  const roleCandidates = state.candidates.filter(
    (c) => !activeRole || c.roleId === activeRole.id
  );

  const systemPrompt = `You are the hirescore pre-hire recruitment assistant. Answer concisely in ${
    locale === "ro" ? "Romanian" : "English"
  } using ONLY the supplied workspace summary. Respect blind mode: if blindMode is true, never reveal unshortlisted candidate names. Return JSON {"answer": "..."}.`;

  const userPrompt = JSON.stringify({
    question,
    blindMode: state.blindMode,
    activeRole: activeRole?.title ?? "",
    candidates: roleCandidates.map((c, idx) => ({
      label:
        state.blindMode && c.decision !== "shortlist" && c.status !== "INTERVIEW_SCHEDULED"
          ? `Candidate #${String.fromCharCode(65 + idx)}`
          : c.fullName,
      score: c.weightedScore,
      mustHavePassed: c.mustHavePassed,
      status: c.status,
      unverifiedClaims: c.criterionResults.filter(
        (r) => r.verificationStatus === "unverified_claim"
      ).length,
    })),
    interviewersCount: state.interviewers.length,
    scheduledInterviewsCount: state.scheduledInterviews.length,
  });

  try {
    const raw = await callProviderJson(resolved, systemPrompt, userPrompt);
    const parsed = QaAnswerSchema.parse(extractJsonBlock(raw));
    return {
      answer: parsed.answer,
      engineUsed: resolved.engine,
      noticeReason: "none",
      rateLimit,
    };
  } catch {
    return {
      answer: answerHiringQuestionDeterministic(question, state, locale),
      engineUsed: "deterministic-fallback",
      noticeReason: "provider_error",
      rateLimit,
    };
  }
}
