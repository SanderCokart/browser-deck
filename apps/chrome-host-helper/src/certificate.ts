import { generateKeyPairSync, randomBytes, sign, X509Certificate } from "node:crypto";

/** What marks a certificate as ours, also in the system's own list. */
export const CERTIFICATE_ISSUER = "TabDeck host helper";

export interface Certificate {
  hostnames: string[];
  key: string;
  cert: string;
}

const DAY_MS = 24 * 60 * 60_000;

/** One DER element: tag, length, content. */
function der(tag: number, ...content: Buffer[]): Buffer {
  const body = Buffer.concat(content);
  if (body.length < 0x80) {
    return Buffer.concat([Buffer.from([tag, body.length]), body]);
  }
  const size = Buffer.alloc(4);
  size.writeUInt32BE(body.length);
  const length = size.subarray(size.findIndex((byte) => byte !== 0));
  return Buffer.concat([Buffer.from([tag, 0x80 | length.length]), length, body]);
}

const sequence = (...content: Buffer[]) => der(0x30, ...content);
const octets = (content: Buffer) => der(0x04, content);
const bits = (content: Buffer, unused = 0) => der(0x03, Buffer.from([unused]), content);
const TRUE = der(0x01, Buffer.from([0xff]));

function oid(dotted: string): Buffer {
  const [first = 0, second = 0, ...rest] = dotted.split(".").map(Number);
  const bytes = [first * 40 + second];
  for (const part of rest) {
    const groups = [part & 0x7f];
    for (let left = part >>> 7; left > 0; left >>>= 7) {
      groups.unshift((left & 0x7f) | 0x80);
    }
    bytes.push(...groups);
  }
  return der(0x06, Buffer.from(bytes));
}

/** UTCTime, which covers dates up to 2049. */
function time(date: Date): Buffer {
  return der(0x17, Buffer.from(`${date.toISOString().replace(/[-:T]/g, "").slice(2, 14)}Z`));
}

function name(commonName: string): Buffer {
  const part = (type: string, value: string) =>
    der(0x31, sequence(oid(type), der(0x0c, Buffer.from(value))));
  return sequence(part("2.5.4.10", CERTIFICATE_ISSUER), part("2.5.4.3", commonName));
}

/** What the system's own confirmation shows; X.509 allows a common name 64 characters. */
function commonNameOf(hostnames: readonly string[]): string {
  const more = hostnames.length > 1 ? ` and ${hostnames.length - 1} more` : "";
  return `TabDeck: ${hostnames[0]!.slice(0, 64 - 9 - more.length)}${more}`;
}

/**
 * A self-signed certificate for exactly these hostnames. It is marked as not
 * being an authority, so it cannot vouch for any other site even while trusted.
 */
export function createCertificate(
  hostnames: readonly string[],
  days: number,
  now = Date.now(),
): Certificate {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const extension = (id: string, critical: boolean, value: Buffer) =>
    sequence(oid(id), ...(critical ? [TRUE] : []), octets(value));
  const ecdsaWithSha256 = sequence(oid("1.2.840.10045.4.3.2"));
  const subject = name(commonNameOf(hostnames));
  // The first byte keeps the serial number positive and at its full length.
  const serial = Buffer.concat([Buffer.from([0x40]), randomBytes(15)]);
  const body = sequence(
    der(0xa0, der(0x02, Buffer.from([2]))),
    der(0x02, serial),
    ecdsaWithSha256,
    subject,
    // From a day ago, for a clock that is a little off.
    sequence(time(new Date(now - DAY_MS)), time(new Date(now + days * DAY_MS))),
    subject,
    publicKey.export({ type: "spki", format: "der" }),
    der(
      0xa3,
      sequence(
        // Basic constraints: empty means "not a certificate authority".
        extension("2.5.29.19", true, sequence()),
        // Key usage: digital signature only.
        extension("2.5.29.15", true, bits(Buffer.from([0x80]), 7)),
        // Extended key usage: web servers only.
        extension("2.5.29.37", false, sequence(oid("1.3.6.1.5.5.7.3.1"))),
        extension(
          "2.5.29.17",
          false,
          sequence(...hostnames.map((hostname) => der(0x82, Buffer.from(hostname)))),
        ),
      ),
    ),
  );
  const cert = sequence(body, ecdsaWithSha256, bits(sign("sha256", body, privateKey)));
  return {
    hostnames: [...hostnames],
    key: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
    cert: new X509Certificate(cert).toString(),
  };
}
