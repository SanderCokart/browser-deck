/** The first-run setup, in order. */
export const SETUP_STEPS = [
  {
    id: "complexity",
    title: "What do you want to use?",
    text: "Pick how much Deck does, or switch each part yourself. The next steps only ask about what you turn on here. You can change all of it later in Settings.",
  },
  {
    id: "theme",
    title: "How should it look?",
    text: "Deck changes along with what you pick. Preview shows how it opens and closes.",
  },
  {
    id: "actions",
    title: "Which buttons do you want on a tab?",
    text: "Point at a tab in the list and these appear at the end of its row.",
  },
  {
    id: "size",
    title: "How big should it be?",
    text: "You can also hold `Ctrl` and turn the scroll wheel, at any time. Try it now: the example follows.",
  },
  {
    id: "sound",
    title: "What should it sound like?",
    text: "Deck clicks and chimes as you use it. Press a button to hear each sound.",
  },
  {
    id: "gaps",
    title: "How much space in between?",
    text: "The example shows search results, with everything you turned on. Change a gap to see what it does.",
  },
  {
    id: "extras",
    title: "Some last details",
    text: "These belong to what you turned on.",
  },
  {
    id: "agents",
    title: "Do you use AI a lot?",
    text: "Claude, Cursor and other AI agents can work with your tabs, folders and spaces. They do that through a small program on your own computer (an MCP server). Do you want to connect one? Otherwise skip this; it stays off.",
  },
] as const;

export type SetupStepId = (typeof SETUP_STEPS)[number]["id"];

/** In `storage.local`: the step someone is at, so that closing the search loses nothing. */
export const SETUP_STEP_KEY = "setupStep";

export const parseSetupStep = (raw: unknown): SetupStepId | null =>
  SETUP_STEPS.find(({ id }) => id === raw)?.id ?? null;

/** The step before (-1) or after (1) one; undefined past either end. */
export const setupStepBeside = (id: SetupStepId, by: 1 | -1): SetupStepId | undefined =>
  SETUP_STEPS[SETUP_STEPS.findIndex((step) => step.id === id) + by]?.id;
