import { useData } from "vitepress";
import { computed } from "vue";

export type AppId = "chrome" | "zen";

/** Which app this page is about: the page's folder, unless a prop says otherwise. */
export function useApp(own: () => AppId | undefined) {
  const { page } = useData();
  return computed<AppId>(
    () => own() ?? (page.value.relativePath.startsWith("zen-deck/") ? "zen" : "chrome"),
  );
}
