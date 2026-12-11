import { describe, expect, it } from "vitest";
import { STRINGS } from "./i18n";
import { sendCodeError } from "./signInError";

const t = STRINGS.jo;

describe("sendCodeError", () => {
  it("names the common failures and keeps the Firebase code", () => {
    expect(sendCodeError(t, { code: "auth/too-many-requests" })).toBe(`${t.codeTooMany} (too-many-requests)`);
    expect(sendCodeError(t, { code: "auth/quota-exceeded" })).toBe(`${t.codeTooMany} (quota-exceeded)`);
    expect(sendCodeError(t, { code: "auth/invalid-phone-number" })).toBe(`${t.badPhone} (invalid-phone-number)`);
    expect(sendCodeError(t, { code: "auth/network-request-failed" })).toBe(`${t.codeNetwork} (network-request-failed)`);
  });
  it("falls back to the general message", () => {
    expect(sendCodeError(t, { code: "auth/internal-error" })).toBe(`${t.codeFailed} (internal-error)`);
    expect(sendCodeError(t, new Error("boom"))).toBe(`${t.codeFailed} (boom)`);
    expect(sendCodeError(t, null)).toBe(t.codeFailed);
  });
});
