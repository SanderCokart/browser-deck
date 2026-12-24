import { linkButtonClass } from "../lib/styles";

const README_URL =
  "https://github.com/SanderCokart/browser-deck/blob/main/apps/chrome-deck/README.md#host-overrides";

/** What the install command does to the computer, for someone about to run it. */
export function HelperFacts() {
  return (
    <details class="mt-[var(--zen-space-2)]">
      <summary class="text-zen-subtle cursor-pointer">What does this install?</summary>
      <ul class="m-0 flex list-disc flex-col gap-[var(--zen-space-1)] pt-[var(--zen-space-2)] pl-[var(--zen-space-4)]">
        <li>
          A few small files in your own user folder: the helper, a script that starts it, and a file
          that tells the browser only TabDeck may start it.
        </li>
        <li>
          On Windows also five registry entries for your user, one per supported browser, that tell
          it where the helper is.
        </li>
        <li>
          No admin rights, and it does not start with your computer. Chrome runs it while a route is
          on and stops it after.
        </li>
        <li>Your traffic is never saved or logged. The helper does not update itself.</li>
        <li>
          The command prints everything it made, and the command that removes it. Removing TabDeck
          from Chrome does not remove the helper.
        </li>
      </ul>
      <a class={linkButtonClass} href={README_URL} target="_blank" rel="noopener noreferrer">
        Read more and check it yourself
      </a>
    </details>
  );
}
