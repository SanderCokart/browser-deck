import type { JSX } from "preact";
import { useRef } from "preact/hooks";
import type { Hsv } from "../model/color";
import { hsvToHex } from "../model/color";

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** Hue around the wheel, saturation from the middle outwards. Arrow keys move both. */
export function ColorWheel({ value, onChange }: { value: Hsv; onChange: (next: Hsv) => void }) {
  const wheel = useRef<HTMLDivElement>(null);
  const angle = (value.h * Math.PI) / 180;

  const pickAt = (event: PointerEvent) => {
    const box = wheel.current!.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * 2 - 1;
    const y = ((event.clientY - box.top) / box.height) * 2 - 1;
    const h = ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360;
    onChange({ ...value, h, s: clamp(Math.hypot(x, y)) });
  };

  const onKeyDown = (event: JSX.TargetedKeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 5 : 1;
    const moves: Record<string, Partial<Hsv> | undefined> = {
      ArrowRight: { h: (value.h + 3 * step) % 360 },
      ArrowLeft: { h: (value.h - 3 * step + 360) % 360 },
      ArrowUp: { s: clamp(value.s + 0.02 * step) },
      ArrowDown: { s: clamp(value.s - 0.02 * step) },
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    onChange({ ...value, ...move });
  };

  return (
    <div
      ref={wheel}
      role="slider"
      tabIndex={0}
      aria-label="Hue and saturation"
      aria-valuemin={0}
      aria-valuemax={360}
      aria-valuenow={Math.round(value.h)}
      aria-valuetext={`Hue ${Math.round(value.h)}°, saturation ${Math.round(value.s * 100)}%`}
      data-testid="zen-color-wheel"
      class="relative size-[132px] shrink-0 cursor-crosshair touch-none rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.2)]"
      style={{
        backgroundImage: [
          `linear-gradient(rgb(0 0 0 / ${1 - value.v}) 0 0)`,
          "radial-gradient(closest-side, #fff, transparent)",
          "conic-gradient(red, yellow, lime, cyan, blue, magenta, red)",
        ].join(", "),
      }}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        pickAt(event);
      }}
      onPointerMove={(event) => {
        if (event.buttons & 1) pickAt(event);
      }}
    >
      <span
        class="pointer-events-none absolute size-[18px] -translate-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.6)]"
        style={{
          left: `${50 + 50 * value.s * Math.sin(angle)}%`,
          top: `${50 - 50 * value.s * Math.cos(angle)}%`,
          backgroundColor: hsvToHex(value),
        }}
      />
    </div>
  );
}
