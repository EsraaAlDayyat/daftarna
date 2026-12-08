// Phase 1 placeholder: proves the app reads words and money formatting from @daftarna/core.
// The real screens come in phases 2–4 (docs/MOBILE-PLAN.md).
import { STRINGS } from "@daftarna/core/i18n";
import { jod } from "@daftarna/core/money";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { colors } from "@/theme";

const t = STRINGS.jo;

export default function Home() {
  return (
    <SafeAreaView style={styles.screen}>
      <Text style={styles.title}>{t.appName}</Text>
      <Text style={styles.tagline}>{t.tagline}</Text>
      <View style={styles.row}>
        <View style={styles.card}>
          <Text style={styles.label}>{t.owedToMe}</Text>
          <Text style={[styles.amount, { color: colors.owedToMe }]}>{jod(0)}</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.label}>{t.iOwe}</Text>
          <Text style={[styles.amount, { color: colors.iOwe }]}>{jod(0)}</Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 20, gap: 12, backgroundColor: colors.background },
  title: { fontSize: 28, fontWeight: "700", color: colors.primary },
  tagline: { fontSize: 16, color: colors.textSecondary },
  row: { flexDirection: "row", gap: 12, marginTop: 8 },
  card: {
    flex: 1, padding: 16, gap: 6, borderRadius: 16, borderWidth: 1,
    borderColor: colors.border, backgroundColor: colors.card,
  },
  label: { fontSize: 14, color: colors.textSecondary },
  amount: { fontSize: 22, fontWeight: "700" },
});
