// Picking one person from the phone's contacts: their name, and their numbers when asked for.
// In the app: the system contact picker (expo-contacts, needs a build that includes it).
// In the browser: the Contact Picker API, which only Chrome on Android has.
import { Contact, requestPermissionsAsync } from "expo-contacts";
import { Platform } from "react-native";

export interface Picked { name: string; phones: string[] }

type ContactsManager = { select(props: string[], opts: { multiple: boolean }): Promise<{ name?: string[]; tel?: string[] }[]> };
const webManager = (): ContactsManager | undefined =>
  (globalThis as { navigator?: { contacts?: ContactsManager } }).navigator?.contacts;

export const canPickContact = (): boolean => (Platform.OS === "web" ? !!webManager() : true);

async function readNative(c: Contact, withPhones: boolean): Promise<Picked> {
  const name = (await c.getFullName()).trim();
  const phones = withPhones ? (await c.getPhones()).map((p) => p.number ?? "").filter(Boolean) : [];
  return { name, phones };
}

/** The chosen contact, or null if none was chosen (or access was refused). */
export async function pickContact(withPhones = false): Promise<Picked | null> {
  if (Platform.OS === "web") {
    const m = webManager();
    if (!m) return null;
    const [c] = await m.select(withPhones ? ["name", "tel"] : ["name"], { multiple: false });
    const name = c?.name?.[0]?.trim() ?? "";
    return name ? { name, phones: c?.tel ?? [] } : null;
  }
  const c = await Contact.presentPicker();
  if (!c) return null;
  try {
    return await readNative(c, withPhones);
  } catch {
    // Reading details can need contacts access on Android: ask once, then try again
    const { granted } = await requestPermissionsAsync();
    return granted ? readNative(c, withPhones) : null;
  }
}

/** Just the name (a gift's recipient). */
export async function pickContactName(): Promise<string | null> {
  return (await pickContact())?.name || null;
}
