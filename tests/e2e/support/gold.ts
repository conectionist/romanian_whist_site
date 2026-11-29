/**
 * The gold titles whose foot colour is under 3:1 on the felt, as the design draws them. The check
 * prints each one, and fails on any gold title or colour that is not here.
 */
export const KNOWN_GOLD_FAILURES: readonly { page: string; color: string }[] = [
  { page: "home", color: "#b98a33" },
  { page: "downloads", color: "#b98a33" },
  { page: "screenshots", color: "#b98a33" },
  { page: "about", color: "#b98a33" },
  { page: "notFound", color: "#b98a33" },
];

/** The foot colour proposed to the owner in place of --gold-deep. Only the tests and the pictures use it. */
export const PROPOSED_GOLD_DEEP = "#d6ab52";
