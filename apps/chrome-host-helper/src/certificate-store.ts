import { X509Certificate } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import * as v from "valibot";
import type { HostCertificates } from "@browser-deck/deck/shared/messaging/protocol";
import { createCertificate, type Certificate } from "./certificate";
import type { SystemTrust } from "./system-trust";

/** Short, because the system has to be asked again only when a new one is made. */
const VALID_DAYS = 90;
/** An almost expired certificate counts as missing, so it is replaced in time. */
const RENEW_BEFORE_MS = 3 * 24 * 60 * 60_000;

const storedSchema = v.object({
  hostnames: v.array(v.string()),
  key: v.string(),
  cert: v.string(),
});

/** What `status` and `uninstall` say about a certificate. */
export interface CertificateSummary {
  hostnames: string[];
  thumbprint: string;
  expires: number;
  trusted: boolean;
}

interface Entry extends Certificate {
  thumbprint: string;
  expires: number;
  trusted: boolean;
}

function toEntry(certificate: Certificate): Entry {
  const parsed = new X509Certificate(certificate.cert);
  return {
    ...certificate,
    thumbprint: parsed.fingerprint.replaceAll(":", ""),
    expires: Date.parse(parsed.validTo),
    trusted: false,
  };
}

/** A certificate's `*.` stands for one label, unlike a route's. */
function covers(name: string, hostname: string): boolean {
  return name.startsWith("*.")
    ? hostname.slice(hostname.indexOf(".") + 1) === name.slice(2)
    : name === hostname;
}

/**
 * The certificates for hostnames that a single tab routes, each with its private
 * key in the user's own folder. One counts only while the system trusts it.
 */
export class CertificateStore {
  readonly #dir: string;
  readonly #trust: SystemTrust | undefined;
  readonly #entries: Entry[] = [];

  constructor(dir: string, trust: SystemTrust | undefined) {
    this.#dir = dir;
    this.#trust = trust;
    let files: string[] = [];
    try {
      files = readdirSync(dir).filter((file) => file.endsWith(".json"));
    } catch {
      // Nothing was made yet.
    }
    for (const file of files) {
      try {
        const stored = v.parse(
          storedSchema,
          JSON.parse(readFileSync(path.join(dir, file), "utf8")),
        );
        this.#entries.push(toEntry(stored));
      } catch {
        // Unreadable, so it cannot be used either.
      }
    }
  }

  /** Asks the system again: the user can remove a certificate there too. */
  async refresh(): Promise<void> {
    await Promise.all(
      this.#entries.map(async (entry) => {
        entry.trusted = (await this.#trust?.has(entry.thumbprint)) ?? false;
      }),
    );
  }

  #usable(): Entry[] {
    const until = Date.now() + RENEW_BEFORE_MS;
    return this.#entries.filter((entry) => entry.trusted && entry.expires > until);
  }

  /** The certificate to answer as `hostname` with. */
  find(hostname: string): Certificate | undefined {
    return this.#usable().find((entry) => entry.hostnames.some((name) => covers(name, hostname)));
  }

  /** Whether HTTPS works for a routed name, which may be a `*.` pattern. */
  isInstalled(name: string): boolean {
    return this.#usable().some((entry) => entry.hostnames.includes(name));
  }

  status(names: readonly string[]): HostCertificates {
    return {
      supported: this.#trust !== undefined,
      installed: names.filter((name) => this.isInstalled(name)),
      missing: names.filter((name) => !this.isInstalled(name)),
      unused: this.#unused(names).flatMap((entry) => entry.hostnames),
    };
  }

  /** Those no routed name uses, or that a newer one replaced. */
  #unused(names: readonly string[]): Entry[] {
    const usable = this.#usable();
    return this.#entries.filter(
      (entry) =>
        entry.trusted &&
        !(usable.includes(entry) && entry.hostnames.some((name) => names.includes(name))),
    );
  }

  /** Makes one certificate for every name without one. Throws when it is not trusted. */
  async trust(names: readonly string[]): Promise<void> {
    const missing = names.filter((name) => !this.isInstalled(name));
    if (missing.length === 0) {
      return;
    }
    if (!this.#trust) {
      throw new Error("Certificates only work on Windows for now.");
    }
    const entry = toEntry(createCertificate(missing, VALID_DAYS));
    mkdirSync(this.#dir, { recursive: true, mode: 0o700 });
    const certFile = path.join(this.#dir, `${entry.thumbprint}.crt`);
    const { hostnames, key, cert } = entry;
    writeFileSync(this.#keyFile(entry), JSON.stringify({ hostnames, key, cert }), { mode: 0o600 });
    try {
      writeFileSync(certFile, cert);
      entry.trusted =
        (await this.#trust.add(certFile)) && (await this.#trust.has(entry.thumbprint));
    } finally {
      rmSync(certFile, { force: true });
      if (!entry.trusted) {
        rmSync(this.#keyFile(entry), { force: true });
      }
    }
    if (!entry.trusted) {
      throw new Error("Windows did not add the certificate, so https:// stays blocked there.");
    }
    this.#entries.push(entry);
  }

  /** Removes the certificates `names` no longer uses, or all of them without names. */
  async removeUnused(names: readonly string[] = []): Promise<void> {
    for (const entry of this.#unused(names)) {
      await this.#trust?.remove(entry.thumbprint);
      if (await this.#trust?.has(entry.thumbprint)) {
        throw new Error("Windows did not remove the certificate.");
      }
      rmSync(this.#keyFile(entry), { force: true });
      this.#entries.splice(this.#entries.indexOf(entry), 1);
    }
  }

  list(): CertificateSummary[] {
    return this.#entries.map(({ hostnames, thumbprint, expires, trusted }) => ({
      hostnames,
      thumbprint,
      expires,
      trusted,
    }));
  }

  /**
   * For the uninstaller: removes every certificate and every key, also of a
   * certificate the user keeps, which nobody can use without its key. Returns
   * those the system still trusts.
   */
  async removeAll(): Promise<CertificateSummary[]> {
    await this.refresh();
    for (const entry of this.#entries.filter(({ trusted }) => trusted)) {
      await this.#trust?.remove(entry.thumbprint);
    }
    await this.refresh();
    const left = this.list().filter(({ trusted }) => trusted);
    rmSync(this.#dir, { recursive: true, force: true });
    this.#entries.length = 0;
    return left;
  }

  #keyFile(entry: Entry): string {
    return path.join(this.#dir, `${entry.thumbprint}.json`);
  }
}
