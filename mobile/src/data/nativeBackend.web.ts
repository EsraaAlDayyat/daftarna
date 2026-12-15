// Browser preview only (Metro picks this file over nativeBackend.ts for web).
// @react-native-firebase has no web version, so the preview runs on sample data instead.
import { createDemoBackend } from "./demoBackend";
import type { NativeBackend } from "./nativeBackend";

export type { NativeBackend, ReceiptPhoto } from "./nativeBackend";

export function createNativeBackend(): NativeBackend {
  return createDemoBackend();
}
