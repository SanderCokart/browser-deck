import type { ComponentChildren } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { debugError } from "@browser-deck/core/debug";
import { cn } from "@browser-deck/ui/cn";
import { settingsKeyClass } from "@browser-deck/ui/button-styles";
import "@browser-deck/ui/hardware/menu.css";
import "@browser-deck/ui/hardware/tour.css";
import { sendExtensionMessage } from "../../../shared/messaging/client";
import { placeCentred, placeNear, type Box } from "../model/place-card";
import { ELSEWHERE, forApp, lowered } from "../model/progress";
import type { Ring, TutorialPlace, TutorialStep, TutorialView } from "../model/steps";
import type { Tutorial } from "./useTutorial";

/** The target can scroll, fold or appear late, so where it is gets asked again. */
const FOLLOW_MS = 150;
/** Until its place is final the popup stays hidden: shown earlier, it jumped there. */
const SETTLE_POLL_MS = 30;
/** That long in one place counts as final; the search may still be opening or filtering. */
const STILL_MS = 90;
/** What it points at never came: show it anyway. */
const GIVE_UP_MS = 1_500;
const RING = 4;

type Spot = { of: string; card: { left: number; top: number }; rings: Box[] };

/**
 * The tutorial's popup on one surface, with a ring around what it is about. It does not
 * block anything: the user does the hands-on steps in the real thing under it.
 */
export function TutorialGuide({
  tutorial,
  place,
  view,
  asideOf,
  onStep,
  onLeave,
}: {
  tutorial: Tutorial;
  place: TutorialPlace;
  view: TutorialView;
  /**
   * The bar every popup sits above on a surface too narrow to have one beside its target. Without
   * it only the hands-on steps move aside, to the corner.
   */
  asideOf?: string;
  /** A step came up here: start it with nothing open, and only its own text typed. */
  onStep?: (step: TutorialStep) => void;
  /** The user clicked a link in the popup, which opens in another tab. */
  onLeave?: () => void;
}) {
  const { step, previous, app, withShortcuts } = tutorial;
  const stepPlace = step && forApp(step.place, app);
  // In Chrome Deck the popup under the toolbar button has this part (TutorialPopup).
  const inPopup = tutorial.opened && app === "chrome";
  const here = stepPlace === place && !inPopup;
  const stepId = here ? step?.id : undefined;

  // The search was opened after it: go on. The one the tab was opened from is still there
  // for a moment, but no longer on screen.
  const fresh = useRef<boolean>();
  if (tutorial.loaded) fresh.current ??= inPopup;
  useEffect(() => {
    if (!inPopup || place !== "search") return;
    if (fresh.current) {
      fresh.current = false;
      tutorial.next();
      return;
    }
    const onVisible = () => {
      if (document.visibilityState === "visible") tutorial.next();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [inPopup, place]);

  const [doneId, setDoneId] = useState<string>();
  const before = useRef({ id: stepId, view });
  if (before.current.id !== stepId) before.current = { id: stepId, view };
  before.current.view = lowered(before.current.view, view);
  const doneNow = here && step?.task?.done(view, before.current.view) === true;
  useEffect(() => {
    if (doneNow) setDoneId(stepId);
  }, [doneNow, stepId]);
  const done = doneNow || (stepId !== undefined && doneId === stepId);

  /** The step whose own text is in the search field by now. */
  const begun = useRef<string>();
  useEffect(() => {
    setDoneId(undefined);
    if (!step || stepId === undefined || tutorial.opened) return;
    // After the search has cleared itself, which it does each time it is shown.
    const timer = setTimeout(() => {
      onStep?.(step);
      begun.current = stepId;
    });
    return () => clearTimeout(timer);
  }, [stepId, tutorial.opened]);

  const scrolled = useRef<string>();
  const kept = useRef<Element>();
  const cardRef = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState<Spot>();
  // The search always says where the tour went on; the panel only right after its own steps.
  const visible =
    step !== undefined &&
    withShortcuts !== undefined &&
    !inPopup &&
    (here || place === "search" || (previous && forApp(previous.place, app) === place));
  /** Another surface has the step: this one only says how to get there. */
  const elsewhere = !here && stepPlace !== undefined ? ELSEWHERE[stepPlace] : undefined;
  const rings = elsewhere ? elsewhere.rings : (tutorial.opened ? step?.opened : step)?.rings;
  const near = asideOf !== undefined || rings !== undefined;
  /** What is being said now: a place found for something else is not for this. */
  const of = `${stepId ?? stepPlace} ${tutorial.opened}`;
  useLayoutEffect(() => {
    if (!visible) return;
    const start = performance.now();
    let since = start;
    let last = "";
    let settled = false;
    const follow = () => {
      const card = cardRef.current;
      if (!card) return;
      const surface = card.closest("[data-zen-ui]");
      const found = (rings ?? []).flatMap((ring) => {
        const element = surface ? findRing(surface, ring) : undefined;
        return element ? [element] : [];
      });
      // Its buttons show, whether or not it is the tab on screen.
      const keep = found
        .map((element) => element.parentElement?.closest(".zs-row"))
        .find((row) => row !== undefined && row !== null);
      if (kept.current !== keep) kept.current?.removeAttribute("data-keep");
      keep?.setAttribute("data-keep", "");
      kept.current = keep;
      const list =
        here && step?.shows === "help" ? surface?.querySelector("[role='tooltip']") : undefined;
      // Of the whole row, not of one button: what opens under a row stays in sight too.
      const around = found.map((element) =>
        boxOf(element.closest(".zs-row, li.cd-row") ?? element),
      );
      if (found[0] && scrolled.current !== stepId) {
        scrolled.current = stepId;
        found[0].scrollIntoView?.({ block: "nearest" });
      }
      const boxes = found
        .filter(isInSight)
        .map(boxOf)
        .filter((box) => box.width > 0);
      const room = { width: window.innerWidth, height: window.innerHeight };
      const size = { width: card.offsetWidth, height: card.offsetHeight };
      const bar = asideOf ? surface?.querySelector(asideOf) : undefined;
      // Tabs and folders come with the list. A bar or a button is there, or never will be.
      const missing =
        (here && step?.shows === "help" && !list) ||
        (surface !== null &&
          (rings ?? []).some((ring) => (ring.row ?? ring.folder) && !findRing(surface, ring)));
      const place = near
        ? placeNear(
            [...around, ...(list ? [boxOf(list)] : [])].filter((box) => box.width > 0),
            size,
            room,
            {
              floor: bar ? boxOf(bar).top : room.height,
              side: here && !tutorial.opened ? step?.popup : undefined,
            },
          )
        : placeCentred(size, room);
      const now = JSON.stringify([place, boxes]);
      if (now !== last) {
        last = now;
        since = performance.now();
      }
      if (!settled) {
        const ready =
          !missing && (!here || rings === undefined || tutorial.opened || begun.current === stepId);
        settled =
          performance.now() - start > GIVE_UP_MS ||
          (ready && performance.now() - since >= STILL_MS);
        if (!settled) return;
      }
      setSpot((shown) => {
        // Gone for a moment, as while the user types: it waits where it is.
        const stays = missing && shown?.of === of ? shown.card : place;
        const next = { of, card: stays, rings: boxes };
        return JSON.stringify(shown) === JSON.stringify(next) ? shown : next;
      });
    };
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      follow();
      timer = setTimeout(tick, settled ? FOLLOW_MS : SETTLE_POLL_MS);
    };
    tick();
    window.addEventListener("resize", follow);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", follow);
      kept.current?.removeAttribute("data-keep");
      kept.current = undefined;
    };
  }, [visible, of, rings, near, asideOf]);

  if (!step || !stepPlace || !visible || !withShortcuts) return null;
  const { title, text } = elsewhere ?? tutorialText(tutorial, step);
  const task = here && !tutorial.opened ? step.task : undefined;
  const message = task && step.message;
  const waiting = task !== undefined && !done;
  const at = spot?.of === of ? spot : undefined;
  const last = tutorial.number === tutorial.count;

  return (
    <>
      {at?.rings.map((ring, index) => (
        <div
          key={index}
          class="zs-tour-ring"
          data-testid="zen-tutorial-ring"
          aria-hidden="true"
          style={{
            left: `${ring.left - RING}px`,
            top: `${ring.top - RING}px`,
            width: `${ring.width + RING * 2}px`,
            height: `${ring.height + RING * 2}px`,
          }}
        />
      ))}
      <div
        ref={cardRef}
        class="zs-menu fixed z-40 flex w-[min(22rem,calc(100vw-24px))] cursor-auto flex-col gap-[var(--zen-space-3)] p-[var(--zen-space-4)] font-[family-name:var(--font-title)] text-[length:var(--zen-text-base)] leading-normal whitespace-normal text-[var(--zs-ink-1)]"
        role="dialog"
        aria-label={`Tutorial: ${title}`}
        data-testid="zen-tutorial"
        data-step={step.id}
        data-shown={at ? "" : undefined}
        style={
          at
            ? { left: `${at.card.left}px`, top: `${at.card.top}px` }
            : { left: 0, top: 0, visibility: "hidden" }
        }
        // Keeps the search field focused, and the click away from what is under it.
        onMouseDown={(event) => {
          event.preventDefault();
          event.stopPropagation();
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          event.stopPropagation();
        }}
      >
        <div class="flex items-baseline justify-between gap-[var(--zen-space-3)]">
          <strong class="text-[length:var(--zen-text-md)] font-semibold">{title}</strong>
          <span class="zs-label shrink-0 text-[var(--zs-ink-3)]">
            {tutorial.number} / {tutorial.count}
          </span>
        </div>
        <p class="m-0 text-[var(--zs-ink-2)]">{withKeys(withShortcuts(text))}</p>
        {message && (
          <div class="flex items-start gap-[var(--zen-space-3)]" data-testid="zen-tutorial-message">
            <span
              class="flex size-[2.2em] shrink-0 items-center justify-center rounded-full bg-[var(--zs-tour)] font-semibold text-white"
              aria-hidden="true"
            >
              {message.from.charAt(0)}
            </span>
            <span class="min-w-0 rounded-[10px] bg-[color-mix(in_srgb,currentColor_9%,transparent)] px-[var(--zen-space-3)] py-[var(--zen-space-2)]">
              <strong class="block text-[0.9em] font-semibold">{message.from}</strong>
              {message.text}{" "}
              <a
                class="cursor-pointer break-all text-[var(--zs-tour)] underline"
                href={message.url}
                data-testid="zen-tutorial-link"
                onClick={(event) => {
                  event.preventDefault();
                  tutorial.tabOpened();
                  onLeave?.();
                }}
              >
                {message.url.replace("https://", "")}
              </a>
            </span>
          </div>
        )}
        {task && (
          <p
            class="m-0 flex gap-[var(--zen-space-2)] font-medium"
            data-testid="zen-tutorial-task"
            data-done={done || undefined}
            aria-live="polite"
          >
            <span class="text-[var(--zs-tour)]" aria-hidden="true">
              {done ? "✓" : "→"}
            </span>
            <span>{done ? "Done." : withKeys(withShortcuts(task.text))}</span>
          </p>
        )}
        <div class="flex items-center gap-[var(--zen-space-2)]">
          {(!last || !here) && (
            <GuideKey id="stop" onClick={tutorial.stop}>
              Stop
            </GuideKey>
          )}
          <span class="flex-1" />
          {previous && !(here && place === "settings") && (
            <GuideKey id="back" onClick={tutorial.back}>
              Back
            </GuideKey>
          )}
          {elsewhere === ELSEWHERE.settings ? (
            <GuideKey
              id="settings"
              strong
              onClick={() =>
                void sendExtensionMessage({ type: "openSettings" }).catch((error) =>
                  debugError("Could not open settings:", error),
                )
              }
            >
              Settings
            </GuideKey>
          ) : (
            <GuideKey id="next" strong={!waiting && here} onClick={tutorial.next}>
              {last ? "Finish" : waiting || !here ? "Skip" : "Next"}
            </GuideKey>
          )}
        </div>
      </div>
    </>
  );
}

function boxOf(element: Element): Box {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { left, top, width, height };
}

const ROWS = "[data-testid='zen-search-item'], li.cd-row";
const FOLDERS = "[data-testid='zen-folder-section'], .cd-folder";

/** Not scrolled away: a ring is over everything, so it would mark what is there instead. */
function isInSight(element: Element): boolean {
  const { left, top, width, height } = element.getBoundingClientRect();
  const [x, y] = [left + width / 2, top + height / 2];
  for (let box = element.parentElement; box; box = box.parentElement) {
    if (getComputedStyle(box).overflowY === "visible") continue;
    const around = box.getBoundingClientRect();
    if (x < around.left || x > around.right || y < around.top || y > around.bottom) return false;
  }
  return true;
}

function findRing(surface: Element, { row, folder, part, opens }: Ring): Element | undefined {
  const named = (selector: string, name: string) =>
    [...surface.querySelectorAll(selector)].find((element) => element.textContent?.includes(name));
  const inside =
    row !== undefined
      ? named(ROWS, `${row} - `)
      : folder !== undefined
        ? named(FOLDERS, folder)
        : surface;
  const opened = opens ? inside?.querySelector(opens) : undefined;
  return opened ?? (part ? inside?.querySelector(part) : inside) ?? undefined;
}

/** The title and text of the step someone is at. */
export function tutorialText(
  { app, opened }: Pick<Tutorial, "app" | "opened">,
  step: TutorialStep,
): { title: string; text: string } {
  const { title, text } = (opened && step.opened) || step;
  return { title, text: forApp(text, app) };
}

export function GuideKey({
  id,
  strong = false,
  onClick,
  children,
}: {
  id: string;
  strong?: boolean;
  onClick: () => void;
  children: ComponentChildren;
}) {
  return (
    <button
      type="button"
      class={cn(settingsKeyClass, strong && "zs-key-red !text-white")}
      data-testid={`zen-tutorial-${id}`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/** `backticks` as keys. */
export function withKeys(text: string): ComponentChildren {
  return text.split("`").map((part, index) =>
    index % 2 === 1 ? (
      <code
        key={index}
        class={cn(
          "rounded-[4px] bg-[color-mix(in_srgb,currentColor_12%,transparent)] px-[0.35em] py-[0.1em] font-mono text-[0.92em]",
          // "-word" must not break after its dash; an address may.
          part.length <= 16 && "whitespace-nowrap",
        )}
      >
        {part}
      </code>
    ) : (
      part
    ),
  );
}
