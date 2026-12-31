import { DeckBridge, type DeckProduct } from "@browser-deck/mcp-bridge/deck-bridge";
import {
  BRIDGE_PORT,
  BRIDGE_PROTOCOL_VERSION,
  ZEN_DECK_EXTENSION_ID,
  type BridgeCommand,
} from "@browser-deck/deck/shared/messaging/bridge-protocol";

/** Firefox's origins are random per install, so Zen Deck has to say its id itself. */
export const ZEN_DECK: DeckProduct = {
  app: "Zen Deck",
  browser: "Zen",
  server: "zen-deck",
  port: BRIDGE_PORT,
  protocolVersion: BRIDGE_PROTOCOL_VERSION,
  isDeckOrigin: (origin) => origin.startsWith("moz-extension://"),
  extensionId: ZEN_DECK_EXTENSION_ID,
};

export type ZenBridge = DeckBridge<BridgeCommand>;
