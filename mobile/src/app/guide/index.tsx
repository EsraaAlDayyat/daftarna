// The explainer video, with the written guide one tap away. The video ships inside the app, so it plays offline.
import { router } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEffect } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";

import { Button, Screen } from "@/screens/ui";
import { useApp } from "@/session/AppData";
import { markGuideWatched } from "@/session/guideWatched";

const VIDEO = require("../../../assets/video/guide.mp4");

export default function GuideVideo() {
  const { t } = useApp();
  // On a short phone, narrow the video so its controls stay above the footer
  const maxWidth = Math.max(160, (useWindowDimensions().height - 230) * (9 / 16));
  const player = useVideoPlayer(VIDEO, (p) => p.play());
  useEffect(markGuideWatched, []);

  function read() {
    player.pause();
    router.push("/guide/topics");
  }

  return (
    <Screen title={t.guideOpen} close onBack={() => router.back()} foot={<Button kind="link" label={t.guideRead} onPress={read} />}>
      <View style={[s.frame, { maxWidth }]}>
        <VideoView player={player} style={s.video} contentFit="contain" nativeControls accessibilityLabel={t.guideVideo} />
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  frame: { alignSelf: "center", width: "100%", borderRadius: 20, overflow: "hidden" },
  video: { width: "100%", aspectRatio: 9 / 16 },
});
