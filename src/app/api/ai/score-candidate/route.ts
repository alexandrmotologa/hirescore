import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { scoreCandidateWithAi } from "@/lib/ai/client";
import { readAiConfigFromRequest } from "@/lib/ai/request-config";
import { JobRoleSchema } from "@/lib/storage/types";

const ScoreRequestSchema = z.object({
  role: JobRoleSchema,
  fileName: z.string().min(1).max(200),
  rawCvText: z.string().min(20).max(20000),
  overrideName: z.string().max(160).optional(),
  overrideEmail: z.string().max(160).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = ScoreRequestSchema.parse(body);
    const config = readAiConfigFromRequest(req);

    const result = await scoreCandidateWithAi({
      role: parsed.role,
      fileName: parsed.fileName,
      rawCvText: parsed.rawCvText.slice(0, 20_000),
      config,
    });

    if (parsed.overrideName?.trim()) {
      result.evaluation.fullName = parsed.overrideName.trim();
    }
    if (parsed.overrideEmail?.trim()) {
      result.evaluation.email = parsed.overrideEmail.trim();
    }

    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to score candidate CV.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
