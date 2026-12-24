import { render } from "preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HostProxyReport, TabHostOverrides } from "../../../shared/types";
import { HostOverridesPopup } from "./HostOverridesPopup";

// Motion imports `react`, which only the apps alias to Preact.
vi.mock("motion/react", async () => {
  const { h } = await import("preact");
  return {
    MotionConfig: ({ children }: { children?: unknown }) => children as never,
    motion: {
      div: ({ children, className }: { children?: unknown; className?: string }) =>
        h("div", { class: className }, children as never),
    },
  };
});

const group = {
  id: "g",
  ip: "10.0.0.12",
  description: "Staging",
  hostnames: ["app.acme.dev"],
  enabled: true,
};

const setup = {
  outdated: false,
  needsRestart: false,
  downloadUrl: "chrome-extension://x/helper.mjs",
  fileName: "helper.mjs",
  command: "node helper.mjs install x",
  extensionId: "x",
};
let report: HostProxyReport;
let tabRoutes: TabHostOverrides[];
const request = vi.fn(async () => false);
const reload = vi.fn();
beforeEach(() => {
  tabRoutes = [];
  report = { logPath: "", proxies: [], problem: "Turn the other one off." };
});

let root: HTMLElement | undefined;
afterEach(() => {
  if (root) {
    render(null, root);
    root.remove();
  }
});

function mount(embedded = false) {
  const sendMessage = vi.fn(async (message: { type: string }) => {
    switch (message.type) {
      case "getTab":
        return { id: 1, title: "App", url: "https://app.acme.dev/", active: true };
      case "getHostProxyStatus":
      case "trustHostCertificates":
      case "removeHostCertificates":
        return report;
      case "getAllTabHostOverrides":
        return tabRoutes;
      case "getGlobalHostOverrides":
        return [group];
      default:
        return [];
    }
  });
  Object.assign(globalThis, {
    browser: {
      permissions: { request },
      runtime: {
        sendMessage,
        reload,
        onMessage: { addListener: vi.fn(), removeListener: vi.fn() },
      },
      storage: {
        local: { get: vi.fn(async () => ({})), set: vi.fn(async () => undefined) },
        onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
      },
    },
  });
  root = document.createElement("div");
  document.body.appendChild(root);
  render(<HostOverridesPopup tabId={1} embedded={embedded} onClose={vi.fn()} />, root);
  return { root, sendMessage };
}

const click = (text: string) =>
  [...root!.querySelectorAll("button")]
    .find((button) => button.textContent?.trim() === text)!
    .click();

describe("HostOverridesPopup", () => {
  it("shows why routes cannot work", async () => {
    const { root } = mount();
    await vi.waitFor(() => expect(root.textContent).toContain("Turn the other one off."));
    expect(root.textContent).toContain("Proxy error");
  });
});

describe("the HTTPS helper setup", () => {
  it("asks for the permission on a click and shows the command", async () => {
    report = { logPath: "", proxies: [], helperSetup: setup };
    const { root } = mount();
    await vi.waitFor(() => expect(root.textContent).toContain(setup.command));
    expect(root.textContent).toContain("HTTP only");
    expect(request).not.toHaveBeenCalled();
    click("Allow and download");
    expect(request).toHaveBeenCalledWith({ permissions: ["nativeMessaging"] });
    await vi.waitFor(() => expect(root.textContent).toContain("Chrome did not allow it."));
  });

  it("says what the command installs, only where there is a helper to install", async () => {
    const without = mount();
    await vi.waitFor(() => expect(without.root.textContent).toContain("Staging"));
    expect(without.root.textContent).not.toContain("What does this install?");
    render(null, without.root);
    without.root.remove();

    report = { logPath: "", proxies: [], helperSetup: setup };
    const { root } = mount();
    await vi.waitFor(() => expect(root.textContent).toContain("What does this install?"));
    expect(root.textContent).toContain("No admin rights");
    expect(root.querySelector("details a")!.getAttribute("href")).toMatch(/README\.md#host-/);
  });

  it("restarts the extension once the permission is granted", async () => {
    report = { logPath: "", proxies: [], helperSetup: { ...setup, needsRestart: true } };
    const { root } = mount();
    await vi.waitFor(() => expect(root.textContent).toContain("Connect"));
    click("Connect");
    await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce());
    expect(browser.storage.local.set).toHaveBeenCalledWith({ reopenHostOverrides: true });
  });

  it("offers an update for a helper that still works", async () => {
    report = {
      ...{
        logPath: "",
        proxies: [{ ip: "10.0.0.12", port: 1, routed: 0, connected: 0, open: 0, lastError: "" }],
      },
      helperSetup: { ...setup, outdated: true, stillWorks: true },
    };
    const { root } = mount();
    await vi.waitFor(() => expect(root.textContent).toContain("A newer helper is available."));
    expect(root.textContent).toContain("Proxy running");
    const field = root.querySelector<HTMLInputElement>("details input")!;
    field.value = "F:\\Downloads";
    field.dispatchEvent(new Event("input", { bubbles: true }));
    await vi.waitFor(() =>
      expect(root.querySelector("code.block")!.textContent).toBe(
        'node "F:\\Downloads\\helper.mjs" install x',
      ),
    );
  });

  it("moves to its own window from the overlay", async () => {
    report = { logPath: "", proxies: [], helperSetup: setup };
    const { root, sendMessage } = mount(true);
    await vi.waitFor(() => expect(root.textContent).toContain("Set up HTTPS"));
    expect(root.textContent).not.toContain(setup.command);
    click("Set up HTTPS…");
    await vi.waitFor(() =>
      expect(sendMessage).toHaveBeenCalledWith({ type: "openHostOverridesPopup", tabId: 1 }),
    );
  });
});

describe("a tab's own routes", () => {
  it("offers this tab only", async () => {
    const { root } = mount();
    await vi.waitFor(() => expect(root.textContent).toContain("Staging"));
    click("Staging");
    await vi.waitFor(() => expect(root.textContent).toContain("Only this tab"));
  });

  it("shows a closed Deck tab by its Deck id", async () => {
    tabRoutes = [{ tabId: 0, domId: "deck-2", groups: [group] }];
    const { root, sendMessage } = mount();
    await vi.waitFor(() => expect(root.textContent).toContain("Other tabs"));
    expect(sendMessage).toHaveBeenCalledWith({ type: "getTab", deckTabId: "deck-2" });
    root.querySelector<HTMLButtonElement>('[data-testid="zen-hosts-other-tabs"] button')!.click();
    await vi.waitFor(() =>
      expect(sendMessage).toHaveBeenCalledWith({ type: "getHostOverrides", deckTabId: "deck-2" }),
    );
    expect(sendMessage).toHaveBeenCalledWith({ type: "getSeenHosts", deckTabId: "deck-2" });
  });
});

describe("the certificate for a tab's own routes", () => {
  const certificates = { supported: true, installed: [], missing: ["app.acme.dev"], unused: [] };
  beforeEach(() => {
    tabRoutes = [{ tabId: 1, groups: [group] }];
    report = { logPath: "", proxies: [], decryptsTabRoutes: true, certificates };
  });

  it("says what the helper can read before asking to trust it", async () => {
    const { root, sendMessage } = mount();
    await vi.waitFor(() => expect(root.textContent).toContain("Trust certificate…"));
    expect(root.textContent).toContain("passwords and login cookies");
    expect(root.querySelector("details")!.open).toBe(true);
    expect(sendMessage).not.toHaveBeenCalledWith({ type: "trustHostCertificates" });
    click("Trust certificate…");
    expect(sendMessage).toHaveBeenCalledWith({ type: "trustHostCertificates" });
  });

  it("offers to remove one that no route uses, also without tab routes", async () => {
    tabRoutes = [];
    report.certificates = { ...certificates, missing: [], unused: ["old.acme.dev"] };
    const { root, sendMessage } = mount();
    await vi.waitFor(() => expect(root.textContent).toContain("old.acme.dev"));
    click("Remove certificate…");
    expect(sendMessage).toHaveBeenCalledWith({ type: "removeHostCertificates" });
  });

  it("is never shown where nothing is decrypted, as in Zen", async () => {
    report = { logPath: "", proxies: [] };
    const { root } = mount();
    await vi.waitFor(() => expect(root.textContent).toContain("Proxy stopped"));
    expect(root.textContent).not.toContain("decrypted");
  });
});
