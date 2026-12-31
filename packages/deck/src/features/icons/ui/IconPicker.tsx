import type { JSX } from "preact";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "preact/hooks";
import { debugError } from "@browser-deck/core/debug";
import { cn } from "@browser-deck/ui/cn";
import { Dialog } from "@browser-deck/ui/primitives/Dialog";
import { Segmented } from "@browser-deck/ui/primitives/Segmented";
import { clearButtonClass, primaryButtonClass } from "../../search/ui/lib/styles";
import { IMAGE_TYPES, shrinkImage } from "../lib/shrink-image";
import {
  loadEmoji,
  loadLucide,
  searchEmoji,
  searchNamed,
  type EmojiEntry,
  type LucideEntry,
} from "../model/icon-catalog";
import { imageRef, lucideRef, parseIconRef, typedEmoji, zenIconRef } from "../model/icon-ref";
import {
  addCustomIcon,
  CUSTOM_ICONS_MAX,
  removeCustomIcon,
  saveLucideIcon,
} from "../model/saved-icons";
import { LucideDrawing, ZenDrawing } from "./DeckIcon";
import { IconGrid, type GridIcon } from "./IconGrid";
import { useCustomIcons, useZenIcons } from "./useSavedIcon";

const SMALL_BUTTON = "px-[var(--zen-space-3)] py-[var(--zen-space-1)]";

type Tab = "zen" | "lucide" | "emoji" | "image";

interface Catalog {
  lucide: LucideEntry[];
  emoji: EmojiEntry[];
}

/** Both sets, loaded when a picker opens. Undefined until then. */
function useCatalog(): Catalog | undefined {
  const [catalog, setCatalog] = useState<Catalog>();
  useEffect(() => {
    let live = true;
    const orNone = (error: unknown) => {
      debugError("Could not load icons:", error);
      return [];
    };
    void Promise.all([loadLucide().catch(orNone), loadEmoji().catch(orNone)]).then(
      ([lucide, emoji]) => {
        if (live) setCatalog({ lucide, emoji });
      },
    );
    return () => {
      live = false;
    };
  }, []);
  return catalog;
}

function startTab(value: string | undefined, first: Tab): Tab {
  const ref = value ? parseIconRef(value) : undefined;
  if (ref?.kind === "text") return typedEmoji(ref.text) ? "emoji" : first;
  // Chrome Deck can show an icon copied from Zen, but has no tab for them.
  if (ref?.kind === "zen" && first !== "zen") return first;
  return ref?.kind ?? first;
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export interface IconPickerProps {
  title: string;
  value?: string | undefined;
  onPick: (icon: string) => void;
  /** Set where having no icon is a choice, and there is one now. */
  onClear?: (() => void) | undefined;
  onCancel: () => void;
}

/** The picker for a Zen space, which starts with the icons Zen itself offers. */
export function ZenIconPicker(props: IconPickerProps) {
  return <IconPicker {...props} zenIcons />;
}

/**
 * Picks an icon: a Lucide drawing, an emoji, or an image of the user's own.
 * One search covers them all, with the number found on each tab. `onPick` gets
 * what to store (see `icon-ref.ts`); its drawing is saved by then.
 */
export function IconPicker({
  title,
  value,
  onPick,
  onClear,
  onCancel,
  zenIcons = false,
}: IconPickerProps & { zenIcons?: boolean }) {
  const gridId = useId();
  const input = useRef<HTMLInputElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const columns = useRef(1);
  const catalog = useCatalog();
  const images = useCustomIcons();
  const zen = useZenIcons(zenIcons);
  const [tab, setTab] = useState<Tab>(() => startTab(value, zenIcons ? "zen" : "lucide"));
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const [error, setError] = useState("");
  /** A click then deletes one of the user's images. */
  const [deleting, setDeleting] = useState(false);
  const onColumns = useCallback((count: number) => {
    columns.current = count;
  }, []);

  useEffect(() => input.current?.focus(), []);

  const found = useMemo((): Record<Tab, readonly GridIcon[]> => {
    const own = Object.entries(images ?? {}).map(([id, image]) => ({ ...image, id, extra: [] }));
    const ofZen = Object.entries(zen ?? {}).map(([id, path]) => ({
      id,
      name: id.replaceAll("-", " "),
      path,
      extra: [],
    }));
    return {
      zen: searchNamed(ofZen, query).map(({ id, name, path }) => ({
        ref: zenIconRef(id),
        name,
        draw: () => <ZenDrawing path={path} class="size-[18px]" />,
      })),
      lucide: searchNamed(catalog?.lucide ?? [], query).map(({ id, name, nodes }) => ({
        ref: lucideRef(id),
        name,
        draw: () => <LucideDrawing nodes={nodes} class="size-[20px]" />,
      })),
      emoji: searchEmoji(catalog?.emoji ?? [], query).map(({ emoji, name }) => ({
        ref: emoji,
        name,
        draw: () => emoji,
      })),
      image: searchNamed(own, query).map(({ id, name, data }) => ({
        ref: imageRef(id),
        name: name || "Image",
        draw: () => <img src={data} alt="" class="size-[24px] object-contain" />,
      })),
    };
  }, [catalog, images, query, zen]);

  const icons = found[tab];
  const searching = query.trim() !== "";
  const ownCount = Object.keys(images ?? {}).length;

  const run = (work: () => Promise<void>) => {
    setError("");
    void work().catch((reason: unknown) => setError(message(reason)));
  };

  const pick = (icon: GridIcon) =>
    run(async () => {
      const ref = parseIconRef(icon.ref);
      if (deleting && ref.kind === "image") return removeCustomIcon(ref.id);
      const nodes =
        ref.kind === "lucide" && catalog?.lucide.find((entry) => entry.id === ref.name)?.nodes;
      onPick(ref.kind === "lucide" && nodes ? await saveLucideIcon(ref.name, nodes) : icon.ref);
    });

  const upload = (chosenFile: File) =>
    run(async () => {
      const data = await shrinkImage(chosenFile);
      onPick(await addCustomIcon({ name: chosenFile.name.replace(/\.[^.]+$/, ""), data }));
    });

  const show = (next: Tab) => {
    setTab(next);
    setDeleting(false);
    setActive(-1);
    setError("");
  };

  const onKeyDown = (event: JSX.TargetedKeyboardEvent<HTMLInputElement>) => {
    // Left and right move the text cursor until the arrows are in the grid.
    const steps: Record<string, number | undefined> = {
      ArrowDown: active < 0 ? 1 : columns.current,
      ArrowUp: -columns.current,
      ...(active >= 0 ? { ArrowRight: 1, ArrowLeft: -1 } : {}),
    };
    const step = steps[event.key];
    if (step === undefined || icons.length === 0) return;
    event.preventDefault();
    // Up from the first row goes back to the text.
    const next = active + step;
    setActive(next < 0 ? -1 : Math.min(next, icons.length - 1));
  };

  return (
    <div
      class="contents"
      data-testid="zen-icon-picker"
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        onCancel();
      }}
    >
      <Dialog
        title={title}
        onSubmit={(event) => {
          event.preventDefault();
          const icon = icons[active] ?? (searching ? icons[0] : undefined);
          if (icon) pick(icon);
        }}
        actions={
          <>
            {onClear && (
              <button
                type="button"
                class={cn(clearButtonClass, "text-[length:var(--zen-text-md)]")}
                data-testid="zen-icon-clear"
                onClick={onClear}
              >
                No icon
              </button>
            )}
            <button
              type="button"
              class={cn(primaryButtonClass, "text-[length:var(--zen-text-md)]")}
              onClick={onCancel}
            >
              Cancel
            </button>
          </>
        }
      >
        <div class="flex flex-col gap-[var(--zen-space-3)]">
          <input
            ref={input}
            class="zs-dialog-field"
            placeholder="Search icons, or paste an emoji"
            aria-label="Search icons"
            role="combobox"
            aria-expanded
            aria-controls={gridId}
            aria-activedescendant={active >= 0 ? `${gridId}-${active}` : undefined}
            spellcheck={false}
            data-testid="zen-icon-picker-search"
            value={query}
            onInput={(event) => {
              const next = event.currentTarget.value;
              setQuery(next);
              setActive(-1);
              if (typedEmoji(next)) show("emoji");
            }}
            onKeyDown={onKeyDown}
          />
          <Segmented
            label="Kind of icon"
            value={tab}
            onChange={show}
            options={(
              [
                ...(zenIcons ? [["zen", "Zen"] as const] : []),
                ["lucide", "Icons"],
                ["emoji", "Emoji"],
                ["image", "Yours"],
              ] as const
            ).map(([kind, label]) => ({
              value: kind,
              label,
              ...(searching ? { count: found[kind].length } : {}),
            }))}
          />
          {icons.length > 0 ? (
            <IconGrid
              id={gridId}
              icons={icons}
              value={value}
              active={active}
              onColumns={onColumns}
              onPick={pick}
            />
          ) : (
            <p class="m-0 flex h-[252px] items-center justify-center text-center text-[length:var(--zen-text-sm)] text-[var(--zs-ink-3)]">
              {!catalog || !images || (zenIcons && !zen)
                ? "Loading…"
                : searching || tab !== "image"
                  ? "Nothing found here."
                  : "Add a PNG, JPG, WebP or SVG. It is kept in this browser only."}
            </p>
          )}
          {tab === "image" && (
            <div class="flex flex-wrap items-center gap-[var(--zen-space-2)]">
              <button
                type="button"
                class={cn(primaryButtonClass, SMALL_BUTTON)}
                data-testid="zen-icon-upload"
                disabled={ownCount >= CUSTOM_ICONS_MAX}
                onClick={() => file.current?.click()}
              >
                Add image…
              </button>
              {ownCount > 0 && (
                <button
                  type="button"
                  class={cn(clearButtonClass, SMALL_BUTTON, deleting && "text-zen-danger")}
                  aria-pressed={deleting}
                  data-testid="zen-icon-delete"
                  onClick={() => setDeleting(!deleting)}
                >
                  {deleting ? "Done deleting" : "Delete images"}
                </button>
              )}
              {deleting && (
                <span class="text-[length:var(--zen-text-sm)] text-[var(--zs-ink-3)]">
                  Click an image to delete it.
                </span>
              )}
              <input
                ref={file}
                type="file"
                hidden
                accept={IMAGE_TYPES}
                onChange={(event) => {
                  const [chosenFile] = event.currentTarget.files ?? [];
                  // Cleared, so choosing the same file again counts as a change.
                  if (chosenFile) upload(chosenFile);
                  event.currentTarget.value = "";
                }}
              />
            </div>
          )}
          {error && (
            <p class="text-zen-danger m-0 text-[length:var(--zen-text-sm)]" role="alert">
              {error}
            </p>
          )}
        </div>
      </Dialog>
    </div>
  );
}
