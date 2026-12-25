import type { CapacitorConfig } from "@capacitor/cli";

const maxApp = process.env["CAP_APP_VARIANT"] === "max";
const config: CapacitorConfig = {
  appId: maxApp ? "com.neuron.max" : "com.jarvis.voiceassistant",
  appName: maxApp ? "MAX" : "AURA",
  webDir: "dist",
  server: {
    androidScheme: "https",
    cleartext: false,
    ...(process.env.CAP_SERVER_URL ? { url: process.env.CAP_SERVER_URL } : {}),
  },
  android: {
    allowMixedContent: false,
  },
  plugins: {
    LocalNotifications: {
      smallIcon: "ic_stat_icon",
      iconColor: "#00E5FF",
    },
    PushNotifications: {
      presentationOptions: ["badge", "sound", "alert"],
    },
  },
};

export default config;
