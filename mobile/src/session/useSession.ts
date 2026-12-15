import { useEffect, useMemo, useState } from "react";
import type { Phone } from "@daftarna/core/phone";

import { createNativeBackend, type NativeBackend } from "@/data/nativeBackend";

export type SessionUser = { phone: Phone; name: string | null; cliq?: string };

let shared: NativeBackend | null = null;
/** One backend for the whole app (Firebase keeps its own connection). */
export function getBackend(): NativeBackend {
  shared ??= createNativeBackend();
  return shared;
}

/** `undefined` while Firebase restores the saved sign-in, then the user or null. */
export function useSession() {
  const backend = useMemo(() => getBackend(), []);
  const [user, setUser] = useState<SessionUser | null | undefined>(undefined);
  useEffect(() => backend.onAuth(setUser), [backend]);
  return { backend, user };
}
