import type { Strings } from "./i18n";

/** Firebase's error code without the "auth/" prefix. Same codes on the web SDK and React Native Firebase. */
export function signInErrorCode(e: unknown): string {
  const err = e as { code?: string; message?: string } | null;
  return String(err?.code ?? err?.message ?? "").replace(/^auth\//, "");
}

/**
 * Plain words for a failed "send code" step. The technical code never reaches the user:
 * callers log it with `console.error` (see `signInErrorCode`).
 */
export function sendCodeError(t: Strings, e: unknown): string {
  const code = signInErrorCode(e);
  return code === "too-many-requests" || code === "quota-exceeded" ? t.codeTooMany
    : code === "invalid-phone-number" ? t.badPhone
    : code === "network-request-failed" ? t.codeNetwork
    : t.codeFailed;
}
