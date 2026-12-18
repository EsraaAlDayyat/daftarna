import "../polyfills";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, Platform, StyleSheet, View } from "react-native";

import { Login } from "@/screens/Login";
import { NameStep } from "@/screens/NameStep";
import { AppDataProvider } from "@/session/AppData";
import { useSession } from "@/session/useSession";
import { colors } from "@/theme";

// The phone app is right-to-left through expo-localization (app.json). The browser preview
// doesn't read that, so it sets the page direction itself.
if (Platform.OS === "web") {
  const html = (globalThis as { document?: { documentElement: { dir: string; lang: string } } }).document?.documentElement;
  if (html) { html.dir = "rtl"; html.lang = "ar"; }
}

/** Signed out: the sign-in screens. Signed in with a name: the app, with live data for every screen. */
export default function RootLayout() {
  const { backend, user } = useSession();
  let body;
  if (user === undefined) body = <View style={s.center}><ActivityIndicator color={colors.primary} /></View>;
  else if (!user) body = <Login backend={backend} />;
  else if (!user.name) body = <NameStep backend={backend} />;
  else {
    body = (
      <AppDataProvider backend={backend} me={user.phone} myName={user.name} myCliq={user.cliq ?? ""}>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="friend/[phone]" />
          <Stack.Screen name="debt" options={{ presentation: "modal" }} />
          <Stack.Screen name="add-friend" options={{ presentation: "modal" }} />
          <Stack.Screen name="settings" options={{ presentation: "modal" }} />
          <Stack.Screen name="group/[id]" />
          <Stack.Screen name="new-group" options={{ presentation: "modal" }} />
          <Stack.Screen name="operation" options={{ presentation: "modal" }} />
          <Stack.Screen name="split" options={{ presentation: "modal" }} />
          <Stack.Screen name="order/[id]" />
          <Stack.Screen name="outing/[id]" />
          <Stack.Screen name="budget/spend" options={{ presentation: "modal" }} />
          <Stack.Screen name="budget/category/[id]" />
          <Stack.Screen name="budget/salary/[id]" />
          <Stack.Screen name="budget/category-edit" options={{ presentation: "modal" }} />
          <Stack.Screen name="budget/settings" />
          <Stack.Screen name="budget/setup" options={{ presentation: "modal" }} />
          <Stack.Screen name="budget/salary-edit" options={{ presentation: "modal" }} />
        </Stack>
      </AppDataProvider>
    );
  }
  return (
    <>
      <StatusBar style="dark" />
      {body}
    </>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background },
});
