import { describe, expect, it } from "vitest";
import { STRINGS } from "./i18n";
import { sendCodeError, signInErrorCode } from "./signInError";

const t = STRINGS.jo;

describe("sendCodeError", () => {
  it("names the common failures without the technical code", () => {
    expect(sendCodeError(t, { code: "auth/too-many-requests" })).toBe(t.codeTooMany);
    expect(sendCodeError(t, { code: "auth/quota-exceeded" })).toBe(t.codeTooMany);
    expect(sendCodeError(t, { code: "auth/invalid-phone-number" })).toBe(t.badPhone);
    expect(sendCodeError(t, { code: "auth/network-request-failed" })).toBe(t.codeNetwork);
  });
  it("falls back to the general message", () => {
    expect(sendCodeError(t, { code: "auth/internal-error" })).toBe(t.codeFailed);
    expect(sendCodeError(t, new Error("boom"))).toBe(t.codeFailed);
    expect(sendCodeError(t, null)).toBe(t.codeFailed);
  });
  it("never shows English codes or brackets to the user (SPEC bug 5)", () => {
    for (const e of [{ code: "auth/too-many-requests" }, { code: "auth/internal-error" }, new Error("boom"), { code: "auth/captcha-check-failed" }]) {
      const msg = sendCodeError(t, e);
      expect(msg).not.toMatch(/[A-Za-z()]/);
    }
  });
});

describe("signInErrorCode", () => {
  it("keeps the code for the console", () => {
    expect(signInErrorCode({ code: "auth/too-many-requests" })).toBe("too-many-requests");
    expect(signInErrorCode(new Error("boom"))).toBe("boom");
    expect(signInErrorCode(null)).toBe("");
  });
});
