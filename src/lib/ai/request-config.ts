import { NextRequest } from "next/server";
import { AiProviderChoiceSchema } from "../storage/types";
import { AiRuntimeConfig } from "./client";
import { getClientIpFromRequest, hashClientIp } from "./rate-limit";

export function readAiConfigFromRequest(req: NextRequest): AiRuntimeConfig {
  const rawProvider = req.headers.get("x-hirescore-provider")?.trim();
  const parsedProvider = AiProviderChoiceSchema.safeParse(rawProvider);
  const apiKey = req.headers.get("x-hirescore-api-key")?.trim();
  const model = req.headers.get("x-hirescore-model")?.trim();
  const clientIpHash = hashClientIp(getClientIpFromRequest(req));

  return {
    provider: parsedProvider.success ? parsedProvider.data : "auto",
    apiKey: apiKey || undefined,
    model: model || undefined,
    clientIpHash,
  };
}
