import { describe, expect, it } from "vitest";
import type { Group, JoinRequest } from "./backend";
import { groupAdmin, joinRequestId, myJoinRequests, requestsForGroup, WEB_URL, webInviteLink } from "./invite";

describe("webInviteLink", () => {
  it("points at the live web app with the group id", () => {
    expect(webInviteLink("abc123")).toBe(`${WEB_URL}?join=abc123`);
  });
  it("keeps other parameters of a custom base", () => {
    expect(webInviteLink("g1", "https://x.test/app?demo")).toBe("https://x.test/app?demo&join=g1");
  });
});

describe("join requests", () => {
  const S = "+962791111111", A = "+962782222222", L = "+962773333333";
  const g: Group = { id: "g1", name: "الشلة", emoji: "🍕", members: [S, A], names: { [S]: "سارة", [A]: "أحمد" }, createdBy: S, createdAt: 1 };
  const req = (phone: string, o: Partial<JoinRequest> = {}): JoinRequest => ({
    id: joinRequestId("g1", phone), groupId: "g1", groupName: g.name, groupEmoji: g.emoji, phone, name: "لينا", admin: S, createdAt: 5, ...o,
  });

  it("the creator decides, or the longest-standing member after the creator leaves", () => {
    expect(groupAdmin(g)).toBe(S);
    expect(groupAdmin({ createdBy: S, members: [A, L] })).toBe(A);
  });
  it("shows the admin only this group's requests, without people who are already in", () => {
    const all = [req(L), req(A), req("+962794444444", { createdAt: 2 }), req(L, { groupId: "g2" })];
    expect(requestsForGroup(all, g, S).map((r) => r.phone)).toEqual(["+962794444444", L]);
    expect(requestsForGroup(all, g, A)).toEqual([]);
  });
  it("my own request goes away once I'm in the group", () => {
    expect(myJoinRequests([req(L), req(A)], [], L)).toHaveLength(1);
    expect(myJoinRequests([req(L)], [g], L)).toEqual([]);
  });
});
