import { ActivityIndicator, StyleSheet, View } from "react-native";

import { Login } from "@/screens/Login";
import { NameStep } from "@/screens/NameStep";
import { Summary } from "@/screens/Summary";
import { useSession } from "@/session/useSession";
import { colors } from "@/theme";

export default function Index() {
  const { backend, user } = useSession();
  if (user === undefined) {
    return <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>;
  }
  if (!user) return <Login backend={backend} />;
  if (!user.name) return <NameStep backend={backend} />;
  return <Summary backend={backend} me={user.phone} name={user.name} />;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background },
});
