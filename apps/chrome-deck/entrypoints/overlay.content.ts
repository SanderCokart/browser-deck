/**
 * In-page search overlay. Chrome lets no extension draw over its own UI, so
 * this covers the page area of the window with a frame of the search page
 * (popup.html?overlay). The frame keeps the page's CSS out and gives the
 * search full extension API access.
 *
 * Not declared in the manifest: the background injects it on Alt+F through
 * activeTab, so the extension needs no access to every site. Running it
 * again asks the frame to close (exit motion) instead of ripping it out.
 * Open/close voices play from the offscreen document (the worker has no DOM).
 */
import { MAX_OPEN_TRANSITION_MS } from "@browser-deck/deck/features/settings/model/display-settings";
import { isHideOmnibarMessage } from "@/features/search/overlay-hide";
import { OVERLAY_HOST_ID } from "@/features/search/overlay-host";

const REQUEST_CLOSE = "chrome-deck:request-close";
const CLOSED = "chrome-deck:close";

function requestOverlayClose(host: Element): void {
  host.dispatchEvent(new Event(REQUEST_CLOSE));
  window.setTimeout(() => {
    if (document.getElementById(OVERLAY_HOST_ID) === host) host.remove();
  }, MAX_OPEN_TRANSITION_MS + 100);
}

const overlayGlobal = globalThis as typeof globalThis & { __chromeDeckHideBound?: boolean };
if (!overlayGlobal.__chromeDeckHideBound) {
  overlayGlobal.__chromeDeckHideBound = true;
  browser.runtime.onMessage.addListener((raw: unknown) => {
    if (!isHideOmnibarMessage(raw)) return;
    const host = document.getElementById(OVERLAY_HOST_ID);
    if (!host) return;
    requestOverlayClose(host);
  });
}

export default defineContentScript({
  // WXT adds these to host_permissions; keep them equal to wxt.config.ts.
  matches: ["<all_urls>"],
  registration: "runtime",
  main() {
    const existing = document.getElementById(OVERLAY_HOST_ID);
    if (existing) {
      requestOverlayClose(existing);
      return;
    }

    const host = document.createElement("div");
    host.id = OVERLAY_HOST_ID;
    // Shadow DOM so page styles cannot reach the frame's box.
    const shadow = host.attachShadow({ mode: "closed" });
    const frame = document.createElement("iframe");
    frame.src = browser.runtime.getURL("/popup.html?overlay");
    frame.allow = "clipboard-write";
    frame.style.cssText =
      "position:fixed;inset:0;width:100vw;height:100vh;border:0;margin:0;padding:0;" +
      "z-index:2147483647;background:transparent;" +
      // Chrome paints a solid canvas behind a frame whose colour scheme differs
      // from its document's: white over Google, black over YouTube. Left alone
      // the frame takes the page's scheme. `light dark` is the system's instead,
      // which popup/index.html asks for too, so the two always agree. Not a fixed
      // scheme: the framed page sees the frame's as the system's, and Deck's
      // system theme would follow it.
      "color-scheme:light dark;" +
      // Until its page is there, Chrome paints an empty frame in the system's
      // dark. See-through, not hidden: a hidden frame could not take the focus.
      "opacity:0;";
    shadow.append(frame);

    const previousFocus = document.activeElement as HTMLElement | null;
    const close = () => {
      window.removeEventListener("message", onMessage);
      host.removeEventListener(REQUEST_CLOSE, onRequestClose);
      host.remove();
      previousFocus?.focus?.();
    };
    const onRequestClose = () => {
      frame.contentWindow?.postMessage({ type: REQUEST_CLOSE }, "*");
    };
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.contentWindow) return;
      if ((event.data as { type?: string } | null)?.type === CLOSED) close();
    };
    host.addEventListener(REQUEST_CLOSE, onRequestClose);
    window.addEventListener("message", onMessage);
    frame.addEventListener("load", () => {
      frame.style.opacity = "1";
      frame.contentWindow?.focus();
    });

    (document.body ?? document.documentElement).append(host);
  },
});
