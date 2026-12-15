import { describe, expect, it } from "vitest";
import { WEB_URL, webInviteLink } from "./invite";

describe("webInviteLink", () => {
  it("points at the live web app with the group id", () => {
    expect(webInviteLink("abc123")).toBe(`${WEB_URL}?join=abc123`);
  });
  it("keeps other parameters of a custom base", () => {
    expect(webInviteLink("g1", "https://x.test/app?demo")).toBe("https://x.test/app?demo&join=g1");
  });
});
