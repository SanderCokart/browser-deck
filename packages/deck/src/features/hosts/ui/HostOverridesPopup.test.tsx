import { render } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";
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

let root: HTMLElement | undefined;
afterEach(() => {
  if (root) {
    render(null, root);
    root.remove();
  }
});

function mount(tabScope: boolean) {
  const sendMessage = vi.fn(async (message: { type: string }) => {
    switch (message.type) {
      case "getTab":
        return { id: 1, title: "App", url: "https://app.acme.dev/", active: true };
      case "getHostProxyStatus":
        return { logPath: "", proxies: [], problem: "Start the server." };
      case "getGlobalHostOverrides":
        return [group];
      default:
        return [];
    }
  });
  Object.assign(globalThis, {
    browser: {
      runtime: {
        sendMessage,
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
  render(<HostOverridesPopup tabId={1} tabScope={tabScope} onClose={vi.fn()} />, root);
  return { root, sendMessage };
}

const click = (text: string) =>
  [...root!.querySelectorAll("button")].find((button) => button.textContent?.trim() === text)!.click();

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
    await vi.waitFor(() => expect(root.textContent).toContain("Start the server."));
    expect(root.textContent).toContain("Proxy error");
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
