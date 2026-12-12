import { Locale } from "../storage/types";
import { Dictionary, en } from "./en";
import { ro } from "./ro";

export type { Dictionary };

export function getDictionary(locale: Locale): Dictionary {
  return locale === "ro" ? ro : en;
}
