import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  HOST_HELPER_PROTOCOL_VERSION,
  type HostHelperRoutes,
} from "@browser-deck/deck/shared/messaging/host-helper-protocol";
import type { HostOverrideGroup } from "@browser-deck/deck/shared/types";
import {
  createHostHelper,
  registerHostHelperRetry,
  type HelperRoutes,
} from "./host-helper";

const group: HostOverrideGroup = {
  ...{ id: "s", ip: "10.0.0.12", description: "", hostnames: ["app.acme.dev"], enabled: true },
};
const routes: HelperRoutes = { groups: [group], tabs: [], certificateNames: [] };

/** A native port whose helper answers with `reply`, or says nothing. */
function fakePort(reply?: (message: HostHelperRoutes) => unknown) {
  let onMessage: (raw: unknown) => void = () => undefined;
  let onDisconnect: () => void = () => undefined;
  const port = {
    onMessage: { addListener: (listener: typeof onMessage) => (onMessage = listener) },
    onDisconnect: { addListener: (listener: typeof onDisconnect) => (onDisconnect = listener) },
    postMessage: vi.fn((message: HostHelperRoutes) => {
      const answer = reply?.(message);
      if (answer) queueMicrotask(() => onMessage(answer));
    }),
    disconnect: vi.fn(),
  };
  const lose = (message: string) => {
    Object.assign(globalThis, { browser: { runtime: { lastError: { message } } } });
    onDisconnect();
  };
  return { port, lose, answer: (raw: unknown) => onMessage(raw) };
}

const report = ({ id }: HostHelperRoutes, protocolVersion = HOST_HELPER_PROTOCOL_VERSION) => ({
  type: "report",
  id,
  protocolVersion,
  port: 4000,
  proxies: [],
});

function helperWith(...ports: (ReturnType<typeof fakePort> | "missing" | "restart")[]) {
  const onLost = vi.fn();
  const connect = vi.fn(async () => {
    const next = ports.shift()!;
    return typeof next === "string" ? next : (next.port as never);
  });
  return { helper: createHostHelper({ onLost, connect }), connect, onLost };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("createHostHelper", () => {
  it("starts the helper once, and stops it when no route is left", async () => {
    const fake = fakePort(report);
    const { helper, connect } = helperWith(fake);
    await expect(helper.sync(routes)).resolves.toMatchObject({
      kind: "running",
      report: { port: 4000 },
    });
    await helper.sync(routes);
    expect(connect).toHaveBeenCalledOnce();
    await helper.sync(undefined);
    expect(fake.port.disconnect).toHaveBeenCalledOnce();
  });

  it("does not start anything without a route", async () => {
    const { helper, connect } = helperWith();
    await helper.sync(undefined);
    expect(connect).not.toHaveBeenCalled();
  });

  it("is missing until allowed and installed, then connects", async () => {
    const absent = fakePort();
    const { helper, onLost } = helperWith("missing", "restart", absent, fakePort(report));
    await expect(helper.sync(routes)).resolves.toEqual({ kind: "missing" });
    await expect(helper.sync(routes)).resolves.toEqual({ kind: "restart" });
    const second = helper.sync(routes);
    await vi.waitFor(() => expect(absent.port.postMessage).toHaveBeenCalled());
    absent.lose("Specified native messaging host not found.");
    await expect(second).resolves.toEqual({ kind: "missing" });
    await expect(helper.sync(routes)).resolves.toMatchObject({ kind: "running" });
    await vi.runAllTimersAsync();
    expect(onLost).not.toHaveBeenCalled();
  });

  it("asks for a new helper when the protocol differs, and drops the old one", async () => {
    const old = fakePort((message) => report(message, 0));
    const { helper } = helperWith(old, fakePort(report));
    await expect(helper.sync(routes)).resolves.toEqual({ kind: "outdated" });
    expect(old.port.disconnect).toHaveBeenCalledOnce();
    await expect(helper.sync(routes)).resolves.toMatchObject({ kind: "running" });
  });

  it("reports a running helper that stopped, waiting longer each time", async () => {
    const [first, second] = [fakePort(report), fakePort(report)];
    const { helper, onLost } = helperWith(first, second);
    await helper.sync(routes);
    first.lose("Native host has exited.");
    await vi.advanceTimersByTimeAsync(1_000);
    expect(onLost).toHaveBeenCalledTimes(1);
    await helper.sync(routes);
    second.lose("Native host has exited.");
    await vi.advanceTimersByTimeAsync(1_000);
    expect(onLost).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(onLost).toHaveBeenCalledTimes(2);
  });

  it("tries a helper that did not answer in time again", async () => {
    const { helper, onLost } = helperWith(fakePort());
    const state = helper.sync(routes);
    await vi.advanceTimersByTimeAsync(5_000);
    await expect(state).resolves.toMatchObject({ kind: "failed" });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(onLost).toHaveBeenCalledOnce();
  });

  it("leaves a long wait to an alarm, which a stopped worker does not lose", async () => {
    const waits: number[] = [];
    const helper = createHostHelper({
      onLost: vi.fn(),
      connect: vi.fn(async () => fakePort().port as never),
      schedule: (run, ms) => {
        waits.push(ms);
        run();
      },
    });
    for (let index = 0; index < 7; index += 1) {
      const state = helper.sync(routes);
      await vi.advanceTimersByTimeAsync(5_000);
      await state;
    }
    expect(waits).toEqual([1, 2, 4, 8, 16, 32, 60].map((seconds) => seconds * 1_000));

    const listeners: ((alarm: { name: string }) => void)[] = [];
    const create = vi.fn(async () => undefined);
    Object.assign(globalThis, {
      browser: {
        alarms: { create, onAlarm: { addListener: (fn: never) => listeners.push(fn) } },
      },
    });
    registerHostHelperRetry();
    const { helper: real, onLost } = helperWith(...Array.from({ length: 6 }, () => fakePort()));
    for (let index = 0; index < 6; index += 1) {
      const state = real.sync(routes);
      await vi.advanceTimersByTimeAsync(5_000);
      await state;
      if (index < 5) await vi.advanceTimersByTimeAsync(16_000);
    }
    expect(create).toHaveBeenCalledOnce();
    const before = onLost.mock.calls.length;
    listeners[0]!({ name: "host-helper-retry" });
    expect(onLost).toHaveBeenCalledTimes(before + 1);
  });

  it("waits for the user to answer the certificate question", async () => {
    let answer: (() => void) | undefined;
    const fake = fakePort((message) => {
      if ((message.type as string) === "routes") return report(message);
      answer = () => fake.answer(report(message));
      return undefined;
    });
    const { helper } = helperWith(fake);
    await expect(helper.certificates("trustCertificates")).resolves.toEqual({ kind: "missing" });
    await helper.sync(routes);
    const trusted = helper.certificates("trustCertificates");
    await vi.advanceTimersByTimeAsync(60_000);
    answer!();
    await expect(trusted).resolves.toMatchObject({ kind: "running" });
  });
});
