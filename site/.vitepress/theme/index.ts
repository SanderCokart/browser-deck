import DefaultTheme from "vitepress/theme";
import type { Theme } from "vitepress";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-mono/600.css";
import Clip from "./Clip.vue";
import Features from "./Features.vue";
import Home from "./Home.vue";
import Shot from "./Shot.vue";
import "./style.css";

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component("Clip", Clip);
    app.component("Features", Features);
    app.component("Home", Home);
    app.component("Shot", Shot);
  },
} satisfies Theme;
