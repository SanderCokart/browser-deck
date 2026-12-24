import { CERTIFICATE_ISSUER } from "./certificate";
import type { CertificateSummary } from "./certificate-store";
import type { Installation } from "./install";

/** A title with one indented line per item, or nothing without items. */
function section(title: string, items: readonly string[]): string[] {
  return items.length > 0 ? [[title, ...items.map((item) => `  ${item}`)].join("\n")] : [];
}

const installed = ({ files, registryKeys, extensionIds }: Installation) => [
  ...section("Files:", files),
  ...section("Registry keys, for your user account only:", registryKeys),
  ...section("Only these extensions may start it:", extensionIds),
];

const describeCertificate = ({ hostnames, expires, trusted }: CertificateSummary) =>
  `${hostnames.join(", ")}: ${trusted ? "trusted" : "not trusted"}, valid until ${new Date(expires).toISOString().slice(0, 10)}`;

export function describeInstall(made: Installation, undo: string): string {
  return [
    "Installed. Go back to TabDeck and press Connect if it asks for it.",
    ...installed(made),
    ...section("To remove it all:", [undo]),
  ].join("\n\n");
}

export function describeStatus(
  found: Installation,
  certificates: readonly CertificateSummary[],
  undo: string,
): string {
  const parts = [
    ...installed(found),
    ...section("Certificates:", certificates.map(describeCertificate)),
  ];
  if (parts.length === 0) {
    return "The TabDeck host helper is not installed.";
  }
  return [
    ...parts,
    ...(certificates.length === 0 ? ["Certificates: none."] : []),
    ...section("To remove it all:", [undo]),
  ].join("\n\n");
}

export function describeUninstall(
  left: Installation,
  trusted: readonly CertificateSummary[],
): string {
  const leftovers = [
    ...section("Could not remove:", [...left.files, ...left.registryKeys]),
    ...section(
      "Windows still trusts these certificates. Their keys are deleted, so the helper can no longer use them. " +
        `To remove them, run certmgr.msc and look for "${CERTIFICATE_ISSUER}" under Trusted Root ` +
        "Certification Authorities, or run:",
      trusted.map(({ thumbprint }) => `certutil -user -delstore Root ${thumbprint}`),
    ),
  ];
  return leftovers.length > 0 ? leftovers.join("\n\n") : "Removed.";
}
