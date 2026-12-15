import { Platform } from "react-native";

// Colours from the daftarna-brand skill. Font is the phone's system font (SPEC), so none is set here.
export const colors = {
  primary: "#1D5C4B",
  background: "#F8F7F4",
  card: "#FFFFFF",
  border: "#E8E5DE",
  text: "#17231F",
  textSecondary: "#56655F",
  owedToMe: "#1D7A55",
  owedToMeBg: "#E3F1EA",
  iOwe: "#B02A42",
  iOweBg: "#FBE7EA",
} as const;

/**
 * Text alignment for the start of a line (the right side in Arabic). The phone swaps "left" to the
 * right by itself because the app is right-to-left; the browser preview doesn't, so it asks for "right".
 */
export const startAlign = Platform.OS === "web" ? "right" : "left";
