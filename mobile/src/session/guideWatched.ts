// Whether the explainer video was opened on this phone. Home shows its link only until then.
// Kept on the device, not in the account: showing the link again on a new phone is harmless.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";

const KEY = "daftarna-guide-watched-v1";

export function markGuideWatched(): void {
  AsyncStorage.setItem(KEY, "1").catch(() => { /* the link stays; harmless */ });
}

/** Read again each time the screen is shown, so the link is gone on the way back from the video. */
export function useGuideWatched(): boolean {
  // True until storage answers, so the link never flashes for someone who has seen the video
  const [watched, setWatched] = useState(true);
  useFocusEffect(useCallback(() => {
    AsyncStorage.getItem(KEY).then((v) => setWatched(v !== null), () => setWatched(true));
  }, []));
  return watched;
}
