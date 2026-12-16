import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Configuration unique Android + iOS : la même base React/Vite sert la PWA et les applications.
 * Les plateformes natives sont générées localement (`npm run cap:android`), jamais versionnées.
 */
const config: CapacitorConfig = {
  appId: "ne.zeinange.app",
  appName: "ZEINANGE",
  webDir: "dist",
  android: { allowMixedContent: false },
  ios: { contentInset: "always" },
  server: {
    androidScheme: "https",
    iosScheme: "https",
    allowNavigation: ["zeinange.benwahab111.workers.dev"],
  },
};

export default config;
