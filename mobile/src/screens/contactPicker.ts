// Picking one person from the phone's contacts, for a name only (a gift's recipient).
// In the app: the system contact picker (expo-contacts, needs a development build that includes it).
// In the browser: the Contact Picker API, which only Chrome on Android has.
import { Contact, requestPermissionsAsync } from "expo-contacts";
import { Platform } from "react-native";

type ContactsManager = { select(props: string[], opts: { multiple: boolean }): Promise<{ name?: string[] }[]> };
const webManager = (): ContactsManager | undefined =>
  (globalThis as { navigator?: { contacts?: ContactsManager } }).navigator?.contacts;

export const canPickContact = (): boolean => (Platform.OS === "web" ? !!webManager() : true);

/** The chosen contact's name, or null if none was chosen (or access was refused). */
export async function pickContactName(): Promise<string | null> {
  if (Platform.OS === "web") {
    const m = webManager();
    if (!m) return null;
    const [c] = await m.select(["name"], { multiple: false });
    return c?.name?.[0]?.trim() || null;
  }
  const c = await Contact.presentPicker();
  if (!c) return null;
  try {
    return (await c.getFullName()).trim() || null;
  } catch {
    // Reading the name can need contacts access on Android: ask once, then try again
    const { granted } = await requestPermissionsAsync();
    return granted ? (await c.getFullName()).trim() || null : null;
  }
}
