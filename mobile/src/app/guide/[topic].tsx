// One topic of the guide: an example of what you'll see, then the steps to get there.
import { router, useLocalSearchParams } from "expo-router";

import { GUIDE_TOPICS, GuideTopic } from "@/screens/Guide";
import { Screen } from "@/screens/ui";
import { useApp } from "@/session/AppData";

export default function GuideTopicPage() {
  const { topic } = useLocalSearchParams<{ topic: string }>();
  const { t } = useApp();
  // An unknown topic (an old link) opens the first one
  const { id } = GUIDE_TOPICS.find((x) => x.id === topic) ?? GUIDE_TOPICS[0];
  return (
    <Screen title={t.guidePages[id].title} onBack={() => router.back()}>
      <GuideTopic id={id} />
    </Screen>
  );
}
