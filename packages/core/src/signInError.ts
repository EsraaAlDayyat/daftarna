import type { Strings } from "./i18n";

/**
 * Plain words for a failed "send code" step, with Firebase's code kept in brackets so a screenshot
 * tells us what happened. Same codes on the web SDK ("auth/too-many-requests") and React Native Firebase.
 */
export function sendCodeError(t: Strings, e: unknown): string {
  const err = e as { code?: string; message?: string } | null;
  const code = String(err?.code ?? err?.message ?? "").replace(/^auth\//, "");
  const why = code === "too-many-requests" || code === "quota-exceeded" ? t.codeTooMany
    : code === "invalid-phone-number" ? t.badPhone
    : code === "network-request-failed" ? t.codeNetwork
    : t.codeFailed;
  return code ? `${why} (${code})` : why;
}
