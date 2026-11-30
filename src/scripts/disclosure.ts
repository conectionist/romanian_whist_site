// Turns each menu of the header from a <details>, which works without this script, into a button
// that shows and hides its list, so that Escape, a click or focus elsewhere and the other menu close it.

interface Disclosure {
  button: HTMLButtonElement;
  panel: HTMLElement;
}

const disclosures: Disclosure[] = [];

function setOpen(disclosure: Disclosure, open: boolean): void {
  disclosure.button.setAttribute("aria-expanded", String(open));
  disclosure.panel.hidden = !open;
}

function isOpen(disclosure: Disclosure): boolean {
  return disclosure.button.getAttribute("aria-expanded") === "true";
}

for (const button of document.querySelectorAll<HTMLButtonElement>("button[data-disclosure]")) {
  const panel = document.getElementById(button.getAttribute("aria-controls") ?? "");
  const details = panel?.closest("details");
  if (!panel || !details) {
    continue;
  }
  const disclosure = { button, panel };
  disclosures.push(disclosure);
  setOpen(disclosure, false);
  details.replaceWith(panel);
  button.hidden = false;

  button.addEventListener("click", () => {
    const open = !isOpen(disclosure);
    for (const other of disclosures) {
      setOpen(other, other === disclosure && open);
    }
  });
}

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") {
    return;
  }
  for (const disclosure of disclosures) {
    if (isOpen(disclosure)) {
      setOpen(disclosure, false);
      disclosure.button.focus();
    }
  }
});

// Focus that moves on, with Tab or otherwise, leaves the menu behind, so the menu closes.
document.addEventListener("focusin", (event) => {
  const target = event.target;
  if (!(target instanceof Node)) {
    return;
  }
  for (const disclosure of disclosures) {
    if (isOpen(disclosure) && !disclosure.button.contains(target) && !disclosure.panel.contains(target)) {
      setOpen(disclosure, false);
    }
  }
});

// A page brought back by the back button comes as it was left, with the menu that led away open.
window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    for (const disclosure of disclosures) {
      setOpen(disclosure, false);
    }
  }
});

document.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof Node)) {
    return;
  }
  for (const disclosure of disclosures) {
    if (isOpen(disclosure) && !disclosure.button.contains(target) && !disclosure.panel.contains(target)) {
      setOpen(disclosure, false);
    }
  }
});
