// The filters of the Screenshots page: a button shows the tiles of its client and hides the others,
// and the counts on the buttons stay as they are. Without this script there are no filters.

const buttons = [...document.querySelectorAll<HTMLButtonElement>("button[data-filter]")];
const items = [...document.querySelectorAll<HTMLElement>("li[data-client]")];

function pick(filter: string): void {
  for (const button of buttons) {
    button.setAttribute("aria-pressed", String(button.dataset.filter === filter));
  }
  for (const item of items) {
    item.hidden = filter !== "all" && item.dataset.client !== filter;
  }
}

for (const button of buttons) {
  button.addEventListener("click", () => pick(button.dataset.filter ?? "all"));
}
