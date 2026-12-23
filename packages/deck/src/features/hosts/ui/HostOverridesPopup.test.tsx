import { render } from "preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HostProxyReport } from "../../../shared/types";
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
};
let report: HostProxyReport;
const request = vi.fn(async () => false);
const reload = vi.fn();
beforeEach(() => {
  report = { logPath: "", proxies: [], problem: "Turn the other one off." };
});

let root: HTMLElement | undefined;
afterEach(() => {
  if (root) {
    render(null, root);
    root.remove();
  }
});

function mount(tabScope: boolean, embedded = false) {
  const sendMessage = vi.fn(async (message: { type: string }) => {
    switch (message.type) {
      case "getTab":
        return { id: 1, title: "App", url: "https://app.acme.dev/", active: true };
      case "getHostProxyStatus":
        return report;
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
  render(
    <HostOverridesPopup tabId={1} tabScope={tabScope} embedded={embedded} onClose={vi.fn()} />,
    root,
  );
  return { root, sendMessage };
}

const click = (text: string) =>
  [...root!.querySelectorAll("button")]
    .find((button) => button.textContent?.trim() === text)!
    .click();

describe("HostOverridesPopup without tab scope", () => {
  it("never asks for a tab's own routes or offers to make one", async () => {
    const { root, sendMessage } = mount(false);
    await vi.waitFor(() => expect(root.textContent).toContain("Staging"));
    expect(root.textContent).toContain("Routes apply to every tab.");
    const asked = sendMessage.mock.calls.map(([message]) => message.type);
    expect(asked).not.toContain("getHostOverrides");
    expect(asked).not.toContain("getAllTabHostOverrides");

    click("Staging");
    await vi.waitFor(() => expect(root.textContent).toContain("Delete group"));
    expect(root.textContent).not.toContain("Only this tab");
    click("Esc");
    await vi.waitFor(() => expect(root.textContent).toContain("Paste hosts file"));
    click("Paste hosts file");
    await vi.waitFor(() => expect(root.querySelector("textarea")).toBeTruthy());
    expect(root.textContent).not.toContain("Only this tab");
  });

  it("shows why routes cannot work", async () => {
    const { root } = mount(false);
    await vi.waitFor(() => expect(root.textContent).toContain("Turn the other one off."));
    expect(root.textContent).toContain("Proxy error");
  });
});

describe("the HTTPS helper setup", () => {
  it("asks for the permission on a click and shows the command", async () => {
    report = { logPath: "", proxies: [], helperSetup: setup };
    const { root } = mount(false);
    await vi.waitFor(() => expect(root.textContent).toContain(setup.command));
    expect(root.textContent).toContain("HTTP only");
    expect(request).not.toHaveBeenCalled();
    click("Allow and download");
    expect(request).toHaveBeenCalledWith({ permissions: ["nativeMessaging"] });
    await vi.waitFor(() => expect(root.textContent).toContain("Chrome did not allow it."));
  });

  it("restarts the extension once the permission is granted", async () => {
    report = { logPath: "", proxies: [], helperSetup: { ...setup, needsRestart: true } };
    const { root } = mount(false);
    await vi.waitFor(() => expect(root.textContent).toContain("Connect"));
    click("Connect");
    await vi.waitFor(() => expect(reload).toHaveBeenCalledOnce());
    expect(browser.storage.local.set).toHaveBeenCalledWith({ reopenHostOverrides: true });
  });

  it("moves to its own window from the overlay", async () => {
    report = { logPath: "", proxies: [], helperSetup: setup };
    const { root, sendMessage } = mount(false, true);
    await vi.waitFor(() => expect(root.textContent).toContain("Set up HTTPS"));
    expect(root.textContent).not.toContain(setup.command);
    click("Set up HTTPS…");
    await vi.waitFor(() =>
      expect(sendMessage).toHaveBeenCalledWith({ type: "openHostOverridesPopup", tabId: 1 }),
    );
  });
});

describe("HostOverridesPopup with tab scope", () => {
  it("offers this tab only", async () => {
    const { root } = mount(true);
    await vi.waitFor(() => expect(root.textContent).toContain("Staging"));
    click("Staging");
    await vi.waitFor(() => expect(root.textContent).toContain("Only this tab"));
  });
});
