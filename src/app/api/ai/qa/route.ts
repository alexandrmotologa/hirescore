import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { answerHiringQuestionWithAi } from "@/lib/ai/client";
import { readAiConfigFromRequest } from "@/lib/ai/request-config";
import { QA_MAX_INPUT_CHARS } from "@/lib/domain/qa-assistant";
import { HiringStateSchema, LocaleSchema } from "@/lib/storage/types";

const QaRequestSchema = z.object({
  question: z.string().min(1).max(QA_MAX_INPUT_CHARS),
  locale: LocaleSchema.default("en"),
  state: HiringStateSchema,
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = QaRequestSchema.parse(body);
    const config = readAiConfigFromRequest(req);

    const res = await answerHiringQuestionWithAi({
      question: parsed.question,
      state: parsed.state,
      locale: parsed.locale,
      config,
    });

    return NextResponse.json(res);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to answer hiring question.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
