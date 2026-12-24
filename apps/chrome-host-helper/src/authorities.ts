import { X509Certificate } from "node:crypto";
import * as tls from "node:tls";
import { CERTIFICATE_ISSUER } from "./certificate";

type CaSource = "default" | "system";
/** Node.js 22.15 and newer. Older ones only know the authorities they ship with. */
const { getCACertificates } = tls as { getCACertificates?: (source: CaSource) => string[] };

let known: string[] | undefined;

/**
 * Who may vouch for a server: what Node.js ships with plus what the system
 * trusts, such as a company's or mkcert's own authority. Our own certificates
 * are in the system's list too and are left out.
 */
export function trustedAuthorities(): string[] {
  known ??= getCACertificates
    ? [
        ...getCACertificates("default"),
        ...getCACertificates("system").filter((pem) => !isOurs(pem)),
      ]
    : [...tls.rootCertificates];
  return known;
}

function isOurs(pem: string): boolean {
  try {
    return new X509Certificate(pem).subject.includes(CERTIFICATE_ISSUER);
  } catch {
    return false;
  }
}
