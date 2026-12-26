// A photo of a bill, from the camera or from the saved pictures (a screenshot works too),
// made smaller before it is sent to be read.
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { launchCameraAsync, launchImageLibraryAsync, requestCameraPermissionsAsync } from "expo-image-picker";
import { Platform } from "react-native";

import type { ReceiptPhoto } from "@/data/nativeBackend";

export type PhotoSource = "camera" | "library";

const MAX_SIDE = 1600; // same as the web's shrinkImage: enough to read, quick to send

/**
 * The chosen photo, null if the person closed the camera or gallery, or "denied" without camera access.
 * Only the camera asks for permission: the system gallery hands over just the picked picture.
 * `onPicked` runs once there is a picture, before it is resized.
 */
export async function getBillPhoto(from: PhotoSource, onPicked: () => void): Promise<ReceiptPhoto | null | "denied"> {
  if (from === "camera" && Platform.OS !== "web" && !(await requestCameraPermissionsAsync()).granted) return "denied";
  const res = await (from === "camera" ? launchCameraAsync : launchImageLibraryAsync)({ mediaTypes: "images", quality: 1 });
  const pic = res.canceled ? undefined : res.assets[0];
  if (!pic) return null;
  onPicked();

  const edit = ImageManipulator.manipulate(pic.uri);
  if (Math.max(pic.width, pic.height) > MAX_SIDE) {
    edit.resize(pic.width > pic.height ? { width: MAX_SIDE } : { height: MAX_SIDE });
  }
  const image = await edit.renderAsync();
  const { base64 } = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85, base64: true });
  if (!base64) throw new Error("no-image-data");
  return { base64, mediaType: "image/jpeg" };
}
