import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHROME_BRIDGE_START_TYPE } from "../model/chrome-bridge-messages";

class FakeSocket {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static all: FakeSocket[] = [];
  readyState = 0;
  onopen?: () => void;
  onmessage?: (event: { data: string }) => void;
  onclose?: () => void;
  onerror?: () => void;
  send = vi.fn();
  constructor() {
    FakeSocket.all.push(this);
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  close() {
    this.readyState = 3;
    this.onclose?.();
  }
}

/** `retry-timer.worker.ts`, on the test's fake clock. */
class FakeTimerWorker {
  onmessage?: () => void;
  timer?: ReturnType<typeof setTimeout>;
  postMessage(delay: number | null) {
    clearTimeout(this.timer);
    if (delay !== null) this.timer = setTimeout(() => this.onmessage?.(), delay);
  }
}

let listening = false;
const look = vi.fn(async () => {
  if (!listening) throw new TypeError("Failed to fetch");
});

async function startClient() {
  let onMessage: (raw: unknown) => void = () => undefined;
  vi.stubGlobal("browser", {
    runtime: {
      onMessage: { addListener: (listener: typeof onMessage) => (onMessage = listener) },
      sendMessage: vi.fn(async () => undefined),
    },
  });
  const { initChromeBridgeClient } = await import("./bridge-client");
  initChromeBridgeClient();
  onMessage({ type: CHROME_BRIDGE_START_TYPE, port: 47653 });
  await vi.advanceTimersByTimeAsync(0);
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.stubGlobal("WebSocket", FakeSocket);
  vi.doMock("./retry-timer.worker?worker", () => ({ default: FakeTimerWorker }));
  vi.stubGlobal("fetch", look);
  FakeSocket.all = [];
  look.mockClear();
  listening = false;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("bridge client", () => {
  it("keeps looking every second and connects as soon as a server listens", async () => {
    await startClient();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(look.mock.calls.length).toBeGreaterThan(115);
    expect(FakeSocket.all).toHaveLength(0);

    listening = true;
    await vi.advanceTimersByTimeAsync(1_000);
    expect(FakeSocket.all).toHaveLength(1);
  });

  it("backs off from a server that refuses it", async () => {
    listening = true;
    await startClient();
    for (let second = 0; second < 60; second += 1) {
      const last = FakeSocket.all.at(-1)!;
      if (last.readyState === 0) {
        last.open();
        last.close();
      }
      await vi.advanceTimersByTimeAsync(1_000);
    }
    expect(FakeSocket.all.length).toBeLessThan(8);
  });

  it("looks again within a second after a welcomed server goes away", async () => {
    listening = true;
    await startClient();
    const [socket] = FakeSocket.all;
    socket!.open();
    socket!.onmessage?.({ data: JSON.stringify({ type: "welcome" }) });
    socket!.close();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(FakeSocket.all).toHaveLength(2);
  });
});
