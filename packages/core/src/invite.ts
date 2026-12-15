// Group invite links. They open the web app, which signs the person in and joins the group.
// The group id is random, so the link itself is what lets someone join.

/** The live web app. The phone app has no address of its own, so its invites point here. */
export const WEB_URL = "https://daftarna-99fad.web.app/";

/** `https://…/?join=<groupId>` (core has no URL class: it runs without browser libraries). */
export function webInviteLink(groupId: string, base: string = WEB_URL): string {
  return `${base}${base.includes("?") ? "&" : "?"}join=${encodeURIComponent(groupId)}`;
}
