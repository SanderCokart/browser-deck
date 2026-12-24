import { PassThrough } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import { readMessages, writeMessage } from "./native-messages";
import { HOST_HELPER_RELEASE } from "@browser-deck/deck/shared/messaging/host-helper-protocol";
import { CertificateStore } from "./certificate-store";
import { serve } from "./serve";

describe("native messages", () => {
  it("reads messages however the stream is cut up", () => {
    const wire = new PassThrough();
    const chunks: Buffer[] = [];
    wire.on("data", (chunk: Buffer) => chunks.push(chunk));
    writeMessage(wire, { a: "é" });
    writeMessage(wire, { b: 2 });
    wire.read();
    const input = new PassThrough();
    const seen: unknown[] = [];
    readMessages(input, (message) => seen.push(message), vi.fn());
    return new Promise<void>((resolve) => {
      setImmediate(() => {
        for (const byte of Buffer.concat(chunks)) input.write(Buffer.from([byte]));
        setImmediate(() => {
          expect(seen).toEqual([{ a: "é" }, { b: 2 }]);
          resolve();
        });
      });
    });
  });

  it("ends once on a stream that is not Chrome's", async () => {
    const input = new PassThrough();
    const onEnd = vi.fn();
    readMessages(input, vi.fn(), onEnd);
    input.end("hello, this is not a message");
    await vi.waitFor(() => expect(onEnd).toHaveBeenCalled());
    await new Promise((resolve) => setImmediate(resolve));
    expect(onEnd).toHaveBeenCalledOnce();
  });
});

describe("serve", () => {
  it("answers routes with the proxy's port and stops with the connection", async () => {
    const input = new PassThrough();
    const output = new PassThrough();
    const replies: unknown[] = [];
    readMessages(output, (message) => replies.push(message), vi.fn());
    const onEnd = vi.fn();
    const proxy = serve(input, output, new CertificateStore("/nowhere", undefined), onEnd);

    writeMessage(input, { type: "something else" });
    const group = {
      ...{ id: "g", ip: "127.0.0.1", description: "" },
      ...{ hostnames: ["app.example.test"], enabled: true },
    };
    writeMessage(input, {
      ...{ type: "routes", id: 7, groups: [group], tabs: [] },
      certificateNames: ["app.example.test"],
    });
    await vi.waitFor(() => expect(replies).toHaveLength(1));
    expect(replies[0]).toMatchObject({
      type: "report",
      id: 7,
      port: proxy.port,
      proxies: [{ ip: "127.0.0.1", port: proxy.port }],
      release: HOST_HELPER_RELEASE,
      certificates: { supported: false, installed: [], missing: ["app.example.test"] },
    });

    input.end();
    await vi.waitFor(() => expect(onEnd).toHaveBeenCalledOnce());
    expect(proxy.port).toBeUndefined();
  });
});
