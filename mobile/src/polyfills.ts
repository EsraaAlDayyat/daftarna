// Hermes has no Web Crypto. @daftarna/core calls crypto.getRandomValues (newLocalId in phone.ts),
// so install it from expo-crypto before any screen loads.
import { getRandomValues } from "expo-crypto";

const g = globalThis as { crypto?: { getRandomValues?: unknown } };
if (typeof g.crypto?.getRandomValues !== "function") {
  g.crypto = { ...g.crypto, getRandomValues };
}
