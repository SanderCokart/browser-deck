import { render } from "preact";
import {
  createSearchSessionCache,
  SearchApp,
} from "@browser-deck/deck/features/search/ui/SearchApp";
import "@browser-deck/ui/fonts.css";
import "@browser-deck/deck/styles.css";
import "./sidebar.css";

/**
 * Zen's sidebar (`sidebar_action`): issues, requests, todos and timers, open
 * beside the page. No tab list, since Zen has its own. It stays open after a
 * click; the toolbar button's menu closes it (sidebar-context-menu.ts).
 */
const root = document.getElementById("app");
if (!root) {
  throw new Error("Missing sidebar mount.");
}

render(
  <SearchApp
    onClose={() => undefined}
    pageJump={5}
    layout="sidepanel"
    cache={createSearchSessionCache()}
  />,
  root,
);
