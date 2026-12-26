// Group invite links. They open the web app, which signs the person in and sends a request to join.
// The group id is random, so only someone with the link can ask; the group's admin then decides.
import type { Group, JoinRequest } from "./backend";
import type { Phone } from "./phone";

/** The live web app. The phone app has no address of its own, so its invites point here. */
export const WEB_URL = "https://daftarna-99fad.web.app/";

/** `https://…/?join=<groupId>` (core has no URL class: it runs without browser libraries). */
export function webInviteLink(groupId: string, base: string = WEB_URL): string {
  return `${base}${base.includes("?") ? "&" : "?"}join=${encodeURIComponent(groupId)}`;
}

/** Who decides on join requests: whoever created the group, or its longest-standing member once they've left. */
export function groupAdmin(g: Pick<Group, "createdBy" | "members">): Phone {
  return g.members.includes(g.createdBy) ? g.createdBy : g.members[0];
}

/** One request per person per group. firestore.rules checks the same id. */
export function joinRequestId(groupId: string, phone: Phone): string {
  return `${groupId}_${phone}`;
}

/** Requests I can decide on in this group, oldest first. Skips anyone who was added by phone meanwhile. */
export function requestsForGroup(requests: JoinRequest[], g: Group, me: Phone): JoinRequest[] {
  return requests
    .filter((r) => r.groupId === g.id && r.admin === me && !g.members.includes(r.phone))
    .sort((a, b) => a.createdAt - b.createdAt);
}

/** My own requests still waiting for an answer. */
export function myJoinRequests(requests: JoinRequest[], groups: Group[], me: Phone): JoinRequest[] {
  return requests.filter((r) => r.phone === me && !groups.some((g) => g.id === r.groupId));
}
