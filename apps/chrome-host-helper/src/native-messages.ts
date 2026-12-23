import type { Readable, Writable } from "node:stream";

/** Far above any real list of routes; a longer length means the stream is not Chrome's. */
const MAX_MESSAGE_BYTES = 8 * 1024 * 1024;

/** Chrome's framing: the JSON's length as 32 bits in the machine's byte order, then the JSON. */
export function writeMessage(output: Writable, message: unknown): void {
  const body = Buffer.from(JSON.stringify(message));
  const length = Buffer.alloc(4);
  // Every platform Chrome ships on is little-endian.
  length.writeUInt32LE(body.length);
  output.write(Buffer.concat([length, body]));
}

/** Calls `onMessage` for each message on `input`, and `onEnd` once when it closes or breaks. */
export function readMessages(
  input: Readable,
  onMessage: (message: unknown) => void,
  onEnd: () => void,
): void {
  let pending = Buffer.alloc(0);
  let ended = false;
  const end = () => {
    if (!ended) {
      ended = true;
      onEnd();
    }
  };
  input.on("data", (chunk: Buffer) => {
    pending = Buffer.concat([pending, chunk]);
    while (!ended && pending.length >= 4) {
      const length = pending.readUInt32LE();
      if (length > MAX_MESSAGE_BYTES) {
        end();
        return;
      }
      if (pending.length < 4 + length) {
        return;
      }
      const body = pending.subarray(4, 4 + length).toString();
      pending = pending.subarray(4 + length);
      let message: unknown;
      try {
        message = JSON.parse(body);
      } catch {
        end();
        return;
      }
      onMessage(message);
    }
  });
  input.on("end", end);
  input.on("close", end);
  input.on("error", end);
}
