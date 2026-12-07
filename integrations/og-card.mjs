// The two pages that the sharing pictures are taken from, which only the dev server has: a build
// ships the pictures, not the pages. A path with a segment that is a language is refused by Astro's
// router, so the language is the end of the name.

export const CARDS = [
  { pattern: "/og-card-ro", entrypoint: "./src/og/ro.astro" },
  { pattern: "/og-card-en", entrypoint: "./src/og/en.astro" },
];

export default function ogCard() {
  return {
    name: "og-card",
    hooks: {
      "astro:config:setup": ({ command, injectRoute }) => {
        if (command !== "dev") {
          return;
        }
        for (const card of CARDS) {
          injectRoute(card);
        }
      },
    },
  };
}
