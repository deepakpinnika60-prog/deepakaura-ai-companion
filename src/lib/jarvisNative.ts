import { registerPlugin, Capacitor } from "@capacitor/core";

// The Android app's native bridge. Only screen capture is used now (screen sharing in Live).
export interface JarvisPlugin {
  startScreenCapture(): Promise<void>;
  getScreenFrame(): Promise<{ running: boolean; jpeg?: string | null }>;
  stopScreenCapture(): Promise<void>;
}

export const Jarvis = registerPlugin<JarvisPlugin>("Jarvis");

/** True only on a native Android build where the custom plugin is available. */
export function hasNativeJarvis(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("Jarvis");
  } catch {
    return false;
  }
}
