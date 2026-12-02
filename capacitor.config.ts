import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.battlebreezearena.game",
  appName: "Battle Breeze Arena",
  webDir: "dist",
  server: {
    url: "https://battle-breeze-arena.lovable.app",
    cleartext: false,
    allowNavigation: ["battle-breeze-arena.lovable.app", "*.supabase.co"],
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
