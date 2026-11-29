// The language menu's links: following one keeps the visitor's pick, which from then on wins over
// their location, and takes the page's #section along to the same section of the other language's page.
import { PICK_KEY } from "./language-choice";

function pick(link: HTMLAnchorElement): void {
  try {
    localStorage.setItem(PICK_KEY, link.dataset.langPick ?? "");
  } catch {
    // A blocked storage only means the pick isn't kept.
  }
  if (location.hash !== "") {
    link.hash = location.hash;
  }
}

for (const link of document.querySelectorAll<HTMLAnchorElement>("a[data-lang-pick]")) {
  link.addEventListener("click", () => pick(link));
  // The middle button opens the link in a new tab, which is a pick too, and fires no click.
  link.addEventListener("auxclick", (event) => {
    if (event.button === 1) {
      pick(link);
    }
  });
}
