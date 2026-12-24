import { useState } from "preact/hooks";
import { errorMessage } from "../../../../shared/log";
import { sendExtensionMessage } from "../../../../shared/messaging/client";
import type { HostCertificates, HostProxyReport } from "../../../../shared/messaging/protocol";
import { linkButtonClass, primaryButtonClass } from "../lib/styles";

export interface TabCertificatesCardProps {
  /** Unknown while the helper does not run. */
  certificates: HostCertificates | undefined;
  /** Whether any tab, open or not, has a route of its own that is on. */
  hasTabRoutes: boolean;
  onReport: (report: HostProxyReport) => void;
}

/**
 * What routing a single tab means in Chrome, in full: the helper decrypts HTTPS
 * to those hostnames, for which the user has to trust a certificate. Shown before
 * anything is trusted, and it stays readable afterwards.
 */
export function TabCertificatesCard({
  certificates,
  hasTabRoutes,
  onReport,
}: TabCertificatesCardProps) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();
  const { supported = true, installed = [], missing = [], unused = [] } = certificates ?? {};
  if (!hasTabRoutes && unused.length === 0) {
    return null;
  }

  const change = (type: "trustHostCertificates" | "removeHostCertificates") => {
    setBusy(true);
    setFailure(undefined);
    sendExtensionMessage({ type })
      .then((report) => {
        onReport(report);
        setFailure(report.problem);
      })
      .catch((reason) => setFailure(errorMessage(reason)))
      .finally(() => setBusy(false));
  };

  return (
    <section
      class="zs-well flex flex-col gap-[var(--zen-space-3)] rounded-[var(--zs-r-lcd)] p-[var(--zen-space-4)] text-[length:var(--zen-text-sm)]"
      aria-label="HTTPS for a single tab"
    >
      {hasTabRoutes && (
        <>
          <p class="m-0">
            <strong>Routes of a single tab are decrypted on this computer.</strong> Chrome does not
            tell a proxy which tab a request is from, and with <code>https://</code> that is
            encrypted. So the TabDeck helper on this computer decrypts the traffic, picks the tab's
            server, and encrypts it again.
          </p>
          <details open={missing.length > 0}>
            <summary class="cursor-pointer">What this means for your data</summary>
            <ul class="m-0 flex list-disc flex-col gap-[var(--zen-space-1)] pt-[var(--zen-space-2)] pl-[var(--zen-space-4)]">
              <li>
                For these hostnames the helper can read everything you send and receive, including
                passwords and login cookies.
              </li>
              <li>
                It does nothing with them. They only pass through: nothing is saved, logged or sent
                anywhere but the site's own server.
              </li>
              <li>
                This covers every tab that opens one of these hostnames, not only the tab with the
                route. Other websites are never decrypted, and neither are hostnames that you only
                route for all tabs.
              </li>
              <li>
                It needs a certificate that Windows trusts, for these hostnames only. The key to it
                stays in a folder of your Windows account. A program that can read that folder could
                pretend to be these sites on this computer. Other apps of yours may trust it too.
              </li>
              <li>
                The helper checks the real server's certificate itself, and refuses a server whose
                certificate is not valid.
              </li>
            </ul>
          </details>
        </>
      )}

      {installed.length > 0 && (
        <p class="m-0 break-words">Trusted, so https:// works: {installed.join(", ")}</p>
      )}

      {hasTabRoutes && !supported && (
        <p class="m-0">
          This only works on Windows for now. In a tab with its own routes, https:// to those
          hostnames is blocked; http:// works.
        </p>
      )}

      {supported && missing.length > 0 && (
        <>
          <p class="m-0 break-words">
            Not trusted yet, so https:// is blocked in the tabs that route it: {missing.join(", ")}
          </p>
          <button
            type="button"
            class={`${primaryButtonClass} self-start`}
            disabled={busy}
            onClick={() => change("trustHostCertificates")}
          >
            {busy ? "Answer the Windows question…" : "Trust certificate…"}
          </button>
          <p class="text-zen-subtle m-0">
            Windows asks you to confirm it. A certificate lasts 90 days; after that you are asked
            again.
          </p>
        </>
      )}

      {unused.length > 0 && (
        <>
          <p class="m-0 break-words">
            Still trusted, but no route uses it now: {unused.join(", ")}
          </p>
          <button
            type="button"
            class={`${linkButtonClass} self-start`}
            disabled={busy}
            onClick={() => change("removeHostCertificates")}
          >
            Remove certificate…
          </button>
        </>
      )}

      {failure && (
        <p class="text-zen-danger m-0" role="alert">
          {failure}
        </p>
      )}
    </section>
  );
}
