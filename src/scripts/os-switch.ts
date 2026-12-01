// The OS switch of each download card, and the choice of a file in the split button's list. The
// page is drawn once, by CSS keyed on the system the script in <head> names; this keeps `data-picked`
// on the card, which then decides which file's panel shows, and `aria-pressed` on the switch.
import { closeDisclosure } from "./disclosure";

/** A panel is named for its system, with "-2" for a system's second file: linux, linux-2. */
const systemOf = (panel: string) => panel.split("-")[0];

for (const card of document.querySelectorAll<HTMLElement>("[data-release-card]")) {
  const buttons = [...card.querySelectorAll<HTMLButtonElement>("button[data-system]")];

  const press = (panel: string) => {
    for (const button of buttons) {
      button.setAttribute("aria-pressed", String(button.dataset.system === systemOf(panel)));
    }
  };
  const pick = (panel: string) => {
    card.dataset.picked = panel;
    press(panel);
  };

  press(document.documentElement.dataset.os ?? "");
  for (const button of buttons) {
    button.addEventListener("click", () => pick(button.dataset.system ?? ""));
  }

  // A row of a list is a link that downloads its file: the card then describes that file, and the
  // list it was chosen from is hidden with its panel, so the keyboard goes on to the new one's arrow.
  for (const link of card.querySelectorAll<HTMLAnchorElement>("[data-split-list] a[data-panel]")) {
    link.addEventListener("click", () => {
      const panel = link.dataset.panel ?? "";
      const list = link.closest<HTMLElement>("[data-split-list]");
      if (list) {
        closeDisclosure(list);
      }
      pick(panel);
      card.querySelector<HTMLElement>(`[data-panel="${panel}"] .arrow`)?.focus();
    });
  }
}
