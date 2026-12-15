// The words themselves live in @daftarna/core (shared with the mobile app).
// This file only adds the web's React context and the saved-choice storage.
import { createContext, useContext } from "react";
import { STRINGS, type Dialect, type Strings } from "@daftarna/core/i18n";

export { STRINGS, type Dialect, type Strings };

const KEY = "daftarna-dialect";
export function getDialect(): Dialect {
  return "jo";
}
export function saveDialect(d: Dialect) {
  try { localStorage.setItem(KEY, d); } catch { /* keep it for this visit only */ }
}

export const LangCtx = createContext<{ t: Strings; dialect: Dialect; setDialect: (d: Dialect) => void }>({
  t: STRINGS.jo, dialect: "jo", setDialect: () => {},
});
export const useT = () => useContext(LangCtx).t;
export const useDialect = () => useContext(LangCtx);
