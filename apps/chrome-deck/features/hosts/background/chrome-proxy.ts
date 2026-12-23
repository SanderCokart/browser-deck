/** Who decides Chrome's proxy, as `chrome.proxy.settings` reports it. */
export type ProxyControl =
  | "not_controllable"
  | "controlled_by_other_extensions"
  | "controllable_by_this_extension"
  | "controlled_by_this_extension";

/** Chrome's proxy setting, narrowed to one PAC script of ours or none. */
export interface ProxySetting {
  /** Installs the script, or hands the setting back to Chrome without one. */
  set(pac: string | undefined): Promise<void>;
  control(): Promise<ProxyControl>;
}

export function chromeProxySetting(): ProxySetting {
  const settings = () => browser.proxy.settings;
  return {
    async set(pac) {
      const current = await settings().get({});
      const ours = current.levelOfControl === "controlled_by_this_extension";
      if (pac === undefined) {
        // Also cleared when another extension is on top, so ours does not
        // come back when that one is removed.
        if (current.levelOfControl !== "controllable_by_this_extension") {
          await settings().clear({ scope: "regular" });
        }
        return;
      }
      // The worker re-applies on every start; writing an equal value would
      // make Chrome drop its open connections for nothing.
      const value = current.value as { pacScript?: { data?: string } } | undefined;
      if (ours && value?.pacScript?.data === pac) {
        return;
      }
      await settings().set({
        scope: "regular",
        value: { mode: "pac_script", pacScript: { data: pac, mandatory: true } },
      });
    },
    control: async () => (await settings().get({})).levelOfControl as ProxyControl,
  };
}
