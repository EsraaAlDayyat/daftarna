// Small shared pieces for the phase 2 screens. Brand colours from src/theme.ts; touch targets ≥ 44.
import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { colors } from "@/theme";

export function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

export function Button({ label, onPress, disabled, busy, kind = "primary" }: {
  label: string; onPress: () => void; disabled?: boolean; busy?: boolean; kind?: "primary" | "link";
}) {
  const off = disabled || busy;
  if (kind === "link") {
    return (
      <Pressable accessibilityRole="button" onPress={onPress} disabled={off} style={styles.link} hitSlop={8}>
        <Text style={styles.linkText}>{label}</Text>
      </Pressable>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [styles.btn, off && styles.btnOff, pressed && styles.btnPressed]}
    >
      {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.btnText}>{label}</Text>}
    </Pressable>
  );
}

export function ErrorText({ children }: { children: string }) {
  return children ? <Text style={styles.err} accessibilityLiveRegion="polite">{children}</Text> : null;
}

export const styles = StyleSheet.create({
  card: {
    padding: 16, gap: 12, borderRadius: 16, borderWidth: 1,
    borderColor: colors.border, backgroundColor: colors.card,
  },
  btn: {
    minHeight: 52, borderRadius: 14, alignItems: "center", justifyContent: "center",
    paddingHorizontal: 16, backgroundColor: colors.primary,
  },
  btnOff: { opacity: 0.5 },
  btnPressed: { opacity: 0.85 },
  btnText: { color: "#FFFFFF", fontSize: 17, fontWeight: "700" },
  link: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  linkText: { color: colors.primary, fontSize: 15, fontWeight: "600" },
  err: { color: colors.iOwe, fontSize: 14 },
  input: {
    minHeight: 52, borderRadius: 12, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: 14, fontSize: 18, color: colors.text, backgroundColor: colors.background,
  },
  label: { fontSize: 15, fontWeight: "600", color: colors.text, textAlign: "left" },
  muted: { fontSize: 14, color: colors.textSecondary, textAlign: "left" },
});
