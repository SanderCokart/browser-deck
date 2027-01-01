import { useEffect, useRef } from "preact/hooks";
import { stepFontSize } from "../../../settings/model/ui-scale";
import type { SoundApi } from "@browser-deck/ui/sound/SoundContext";

/**
 * Ctrl + mouse wheel over the overlay grows or shrinks the font size, one pixel a
 * notch. Each step that actually moves ticks, the same as the font size slider. The listener is not passive
 * so the wheel can cancel the browser's own Ctrl + wheel page zoom.
 */
export function useCtrlWheelFontSize(
  element: HTMLElement | null,
  fontSize: number,
  /** Saves it too. The same each render. */
  onChange: (fontSize: number) => void,
  enabled: boolean,
  sound?: SoundApi,
): void {
  // Kept current by hand, not on every render: a fast burst of notches must step
  // from the value just set, not from a prop that is still to come.
  const latest = useRef(fontSize);
  const soundRef = useRef(sound);

  useEffect(() => {
    latest.current = fontSize;
  }, [fontSize]);

  useEffect(() => {
    soundRef.current = sound;
  }, [sound]);

  useEffect(() => {
    if (!enabled || !element) return;

    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      const next = stepFontSize(latest.current, event.deltaY);
      if (next === latest.current) return;
      latest.current = next;
      soundRef.current?.play("tick");
      onChange(next);
    };

    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [enabled, element, onChange]);
}
