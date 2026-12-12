import { en, Dictionary } from "./en";

export type { Dictionary };

export function getDictionary(): Dictionary {
  return en;
}
