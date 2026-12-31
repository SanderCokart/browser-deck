import { DeckBridge, type DeckProduct } from "@browser-deck/mcp-bridge/deck-bridge";
import {
  CHROME_BRIDGE_PORT,
  CHROME_BRIDGE_PROTOCOL_VERSION,
  CHROME_DECK_ORIGIN,
  type ChromeBridgeCommand,
} from "@browser-deck/deck/shared/messaging/chrome-bridge-protocol";

/** Chrome puts the extension's id in the origin, so the origin alone proves who connects. */
export const CHROME_DECK: DeckProduct = {
  app: "Chrome Deck",
  browser: "Chrome",
  server: "chrome-deck",
  port: CHROME_BRIDGE_PORT,
  protocolVersion: CHROME_BRIDGE_PROTOCOL_VERSION,
  isDeckOrigin: (origin) => origin === CHROME_DECK_ORIGIN,
};

export type ChromeBridge = DeckBridge<ChromeBridgeCommand>;
