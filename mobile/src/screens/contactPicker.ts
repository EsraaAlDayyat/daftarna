// Picking one person from the phone's contacts, for a name only (a gift's recipient).
// In the browser this is the Contact Picker API (Chrome on Android). The app build would need
// expo-contacts and a new development build, so there it isn't offered yet.
import { Platform } from "react-native";

type ContactsManager = { select(props: string[], opts: { multiple: boolean }): Promise<{ name?: string[] }[]> };
const manager = (): ContactsManager | undefined =>
  Platform.OS === "web" ? (globalThis as { navigator?: { contacts?: ContactsManager } }).navigator?.contacts : undefined;

export const canPickContact = (): boolean => !!manager();

/** The chosen contact's name, or null if none was chosen. */
export async function pickContactName(): Promise<string | null> {
  const m = manager();
  if (!m) return null;
  const [c] = await m.select(["name"], { multiple: false });
  return c?.name?.[0]?.trim() || null;
}
