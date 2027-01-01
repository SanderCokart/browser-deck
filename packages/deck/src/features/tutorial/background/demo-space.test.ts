import { beforeEach, expect, it, vi } from "vitest";
import { registerDemoSpace } from "./demo-space";

type Changes = Record<string, { newValue?: unknown }>;
let store: Record<string, unknown>;
let changed: (changes: Changes, area: string) => void;
const host = {
  create: vi.fn(async () => ({ id: "demo", back: "mine" })),
  remove: vi.fn(async () => undefined),
};
const setStep = (tutorialStep: string | null) => {
  store.tutorialStep = tutorialStep;
  changed({ tutorialStep: { newValue: tutorialStep } }, "local");
};

beforeEach(() => {
  store = {};
  host.create.mockClear();
  host.remove.mockClear();
  Object.assign(globalThis, {
    browser: {
      storage: {
        local: {
          get: async () => ({ ...store }),
          set: async (values: object) => void Object.assign(store, values),
          remove: async (key: string) => void delete store[key],
        },
        onChanged: { addListener: (listener: typeof changed) => (changed = listener) },
      },
    },
  });
});

it("is there from the first step to the last, and made once", async () => {
  registerDemoSpace(host);
  setStep("welcome");
  await vi.waitFor(() => expect(store.tutorialSpace).toMatchObject({ id: "demo", back: "mine" }));
  setStep("find");
  setStep(null);
  await vi.waitFor(() => expect(store.tutorialSpace).toBeUndefined());
  expect(host.create).toHaveBeenCalledOnce();
  expect(host.remove).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ id: "demo", back: "mine" }),
  );
});

it("is made anew when the tour starts over", async () => {
  registerDemoSpace(host);
  setStep("menu");
  setStep(null);
  setStep("welcome");
  await vi.waitFor(() => expect(host.create).toHaveBeenCalledTimes(2));
  expect(host.remove).toHaveBeenCalledOnce();
});

it("is cleaned up at the next start when the browser stopped before that", async () => {
  store = { tutorialStep: null, tutorialSpace: { id: "demo" } };
  registerDemoSpace(host);
  await vi.waitFor(() => expect(host.remove).toHaveBeenCalledExactlyOnceWith({ id: "demo" }));
});

it("lets the tour run without it when it cannot be made", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  host.create.mockRejectedValueOnce(new Error("no spaces"));
  registerDemoSpace(host);
  setStep("welcome");
  await vi.waitFor(() => expect(store.tutorialSpace).toMatchObject({ id: "" }));
  setStep(null);
  await vi.waitFor(() => expect(store.tutorialSpace).toBeUndefined());
  expect(host.remove).not.toHaveBeenCalled();
});

it("takes the todo it had the user type, and leaves the others", async () => {
  const mine = { id: "1", title: "Call Sam", createdAt: 1 };
  store = { customTodos: [mine] };
  registerDemoSpace(host);
  setStep("welcome");
  await vi.waitFor(() => expect(store.tutorialSpace).toBeDefined());
  const typed = { title: "call Sam", createdAt: Date.now() + 1 };
  const other = { id: "3", title: "buy pizza", createdAt: Date.now() + 1 };
  store.customTodos = [mine, { id: "2", ...typed }, other];
  setStep(null);
  await vi.waitFor(() => expect(store.customTodos).toEqual([mine, other]));
});
