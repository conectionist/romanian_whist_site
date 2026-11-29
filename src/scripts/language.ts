// The language menu's links: a click keeps the visitor's pick, which from then on wins over their
// location, and takes the page's #section along to the same section of the other language's page.
import { PICK_KEY } from "./language-choice";

for (const link of document.querySelectorAll<HTMLAnchorElement>("a[data-lang-pick]")) {
  link.addEventListener("click", () => {
    try {
      localStorage.setItem(PICK_KEY, link.dataset.langPick ?? "");
    } catch {
      // A blocked storage only means the pick isn't kept.
    }
    if (location.hash !== "") {
      link.hash = location.hash;
    }
  });
}
