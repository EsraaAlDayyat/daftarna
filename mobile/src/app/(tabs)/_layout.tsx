import { Tabs } from "expo-router/js-tabs";

import { Icon } from "@/screens/ui";
import { useApp } from "@/session/AppData";
import { colors } from "@/theme";

export default function TabsLayout() {
  const { t } = useApp();
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: colors.primary,
      tabBarInactiveTintColor: colors.textSecondary,
      tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border, height: 64, paddingTop: 6 },
      tabBarLabelStyle: { fontSize: 13, fontWeight: "700" },
      sceneStyle: { backgroundColor: colors.background },
    }}>
      <Tabs.Screen name="index" options={{ title: t.tabHome, tabBarIcon: ({ color }) => <Icon name="home" color={String(color)} /> }} />
      <Tabs.Screen name="groups" options={{ title: t.groupsTab, tabBarIcon: ({ color }) => <Icon name="grid" color={String(color)} /> }} />
      {/* SPEC: الميزانية sits between المجموعات and الأصدقاء */}
      <Tabs.Screen name="budget" options={{ title: t.budgetTab, tabBarIcon: ({ color }) => <Icon name="credit-card" color={String(color)} /> }} />
      <Tabs.Screen name="friends" options={{ title: t.friendsTitle, tabBarIcon: ({ color }) => <Icon name="users" color={String(color)} /> }} />
    </Tabs>
  );
}
