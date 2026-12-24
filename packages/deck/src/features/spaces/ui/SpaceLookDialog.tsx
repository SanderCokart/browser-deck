import { useEffect, useRef, useState } from "preact/hooks";
import { cn } from "@browser-deck/ui/cn";
import { Dialog } from "@browser-deck/ui/primitives/Dialog";
import { Slider } from "@browser-deck/ui/primitives/Slider";
import { clearButtonClass, primaryButtonClass } from "../../search/ui/lib/styles";
import { hexToHsv, hsvToHex, isLightColor, type Hsv } from "../model/color";
import { textureImage } from "../model/frame-style";
import {
  FRAME_TEXTURES,
  PLAIN_LOOK,
  SCALE_MAX,
  SCALE_MIN,
  type FrameTexture,
  type SpaceLook,
} from "../model/space-look";
import { ColorWheel } from "./ColorWheel";

const TEXTURE_LABEL: Record<FrameTexture, string> = {
  none: "None",
  grain: "Grain",
  grit: "Grit",
  dots: "Dots",
  lines: "Lines",
};
/** Where the wheel starts for a space without a colour. */
const FIRST_COLOR: Hsv = { h: 262, s: 0.45, v: 0.45 };
/** Enough to see a texture on its small tile, whatever its strength. */
const TILE_STRENGTH = 100;

const labelClass = "text-[length:var(--zen-text-sm)] text-[var(--zs-ink-2)]";

/**
 * A space's frame colour, on a wheel, and the texture over it. Every change goes
 * to `onPreview`, which paints the real frame; Save keeps it.
 */
export function SpaceLookDialog({
  title,
  value = PLAIN_LOOK,
  onPreview,
  onSave,
  onCancel,
}: {
  title: string;
  value?: SpaceLook | undefined;
  onPreview: (look: SpaceLook) => void;
  onSave: (look: SpaceLook) => void;
  onCancel: () => void;
}) {
  const [look, setLook] = useState(value);
  // Kept beside the hex colour, which forgets the hue of black and grey.
  const [hsv, setHsv] = useState(() => (value.color ? hexToHsv(value.color) : FIRST_COLOR));
  const [typed, setTyped] = useState(value.color ?? "");
  const cancel = useRef(onCancel);
  cancel.current = onCancel;

  const change = (next: SpaceLook) => {
    setLook(next);
    onPreview(next);
  };
  const pick = (next: Hsv) => {
    const color = hsvToHex(next);
    setHsv(next);
    setTyped(color);
    change({ ...look, color });
  };
  const type = (text: string) => {
    setTyped(text);
    const color = `#${text.trim().replace(/^#/, "").toLowerCase()}`;
    if (!/^#[0-9a-f]{6}$/.test(color)) return;
    setHsv(hexToHsv(color));
    change({ ...look, color });
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      cancel.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  const tileTheme = look.color && !isLightColor(look.color) ? "dark" : "light";

  return (
    <Dialog
      title={title}
      clearBackdrop
      onSubmit={(event) => {
        event.preventDefault();
        onSave(look);
      }}
      actions={
        <>
          <button
            type="button"
            class={cn(clearButtonClass, "text-[length:var(--zen-text-md)]")}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button type="submit" class={cn(primaryButtonClass, "text-[length:var(--zen-text-md)]")}>
            Save
          </button>
        </>
      }
    >
      <div
        class="zen-scroll -m-[3px] flex max-h-[calc(100vh-190px)] flex-col gap-[var(--zen-space-3)] overflow-y-auto p-[3px]"
        data-testid="zen-space-look"
      >
        <div class="flex items-center gap-[var(--zen-space-4)]">
          <ColorWheel value={hsv} onChange={pick} />
          <div class="flex min-w-0 flex-1 flex-col gap-[var(--zen-space-2)]">
            <label class={cn(labelClass, "flex flex-col gap-[var(--zen-space-1)]")}>
              Color
              <input
                class="zs-dialog-field"
                value={typed}
                placeholder="Theme"
                spellcheck={false}
                maxLength={7}
                onInput={(event) => type(event.currentTarget.value)}
              />
            </label>
            <button
              type="button"
              class={cn(clearButtonClass, "px-[var(--zen-space-2)] py-[var(--zen-space-1)]")}
              disabled={!look.color}
              onClick={() => {
                const { color: _theme, ...rest } = look;
                setTyped("");
                change(rest);
              }}
            >
              Use theme
            </button>
          </div>
        </div>
        <div class="flex flex-col gap-[var(--zen-space-1)]">
          <span class={labelClass}>Brightness</span>
          <Slider
            fill
            label="Brightness"
            min={0}
            max={100}
            step={1}
            unit="%"
            value={Math.round(hsv.v * 100)}
            onChange={(percent) => pick({ ...hsv, v: percent / 100 })}
          />
        </div>
        <fieldset class="m-0 min-w-0 border-0 p-0">
          <legend class={cn(labelClass, "mb-[var(--zen-space-1)] p-0")}>Texture</legend>
          <div class="grid grid-cols-5 gap-[var(--zen-space-2)]">
            {FRAME_TEXTURES.map((texture) => (
              <label
                key={texture}
                class="relative flex cursor-pointer flex-col items-center gap-[var(--zen-space-1)] text-[length:var(--zen-text-xs)]"
              >
                <input
                  type="radio"
                  name="texture"
                  class="peer absolute inset-0 m-0 cursor-pointer opacity-0"
                  data-testid={`zen-texture-${texture}`}
                  checked={look.texture === texture}
                  onChange={() => change({ ...look, texture })}
                />
                <span
                  class="block h-[34px] w-full rounded-[var(--zs-r-seg)] shadow-[inset_0_0_0_1px_var(--zs-line-strong)] peer-checked:shadow-[0_0_0_2px_var(--zs-red)] peer-focus-visible:outline-2 peer-focus-visible:outline-[var(--zs-ink-1)]"
                  style={{
                    backgroundColor: look.color ?? "var(--zs-chassis)",
                    backgroundImage: textureImage(
                      { texture, strength: TILE_STRENGTH, scale: look.scale },
                      tileTheme,
                    ),
                  }}
                />
                {TEXTURE_LABEL[texture]}
              </label>
            ))}
          </div>
        </fieldset>
        <div class="flex flex-col gap-[var(--zen-space-1)]">
          <span class={labelClass}>Texture strength</span>
          <Slider
            fill
            label="Texture strength"
            min={0}
            max={100}
            step={5}
            unit="%"
            disabled={look.texture === "none"}
            value={look.strength}
            onChange={(strength) => change({ ...look, strength })}
          />
        </div>
        <div class="flex flex-col gap-[var(--zen-space-1)]">
          <span class={labelClass}>Texture size</span>
          <Slider
            fill
            label="Texture size"
            min={SCALE_MIN}
            max={SCALE_MAX}
            step={10}
            unit="%"
            disabled={look.texture === "none"}
            value={look.scale}
            onChange={(scale) => change({ ...look, scale })}
          />
        </div>
      </div>
    </Dialog>
  );
}
