// The clips: each plays while it is on screen, unless the visitor asks for less motion or has paused
// it, and gets a round button of its own in place of the browser's controls. Without this script
// the browser's controls are there and nothing plays by itself.

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
// An open dialog covers the page with a ground that is a little see-through, and its button can't be reached from behind it.
const covered = (): boolean => document.querySelector("dialog[open]") !== null;
const updates: (() => void)[] = [];

for (const video of document.querySelectorAll<HTMLVideoElement>("video[data-clip]")) {
  const button = video.parentElement?.querySelector<HTMLButtonElement>("[data-clip-button]");
  const state = button?.querySelector<HTMLElement>("[data-clip-state]");
  if (!button || !state) {
    continue;
  }
  video.removeAttribute("controls");
  button.hidden = false;

  // What the visitor chose, which outlasts the clip going off screen and coming back.
  let choice: "play" | "pause" | null = null;

  const show = (): void => {
    button.toggleAttribute("data-paused", video.paused);
    state.textContent = (video.paused ? button.dataset.labelPlay : button.dataset.labelPause) ?? "";
  };
  const play = (): void => {
    video.play().catch(() => undefined);
  };

  video.addEventListener("play", show);
  video.addEventListener("pause", show);
  show();

  button.addEventListener("click", () => {
    choice = video.paused ? "play" : "pause";
    if (choice === "play") {
      play();
    } else {
      video.pause();
    }
  });

  let onScreen = false;
  const update = (): void => {
    if (!onScreen || covered()) {
      video.pause();
    } else if (choice === "play" || (choice === null && !reduceMotion.matches)) {
      play();
    }
  };
  updates.push(update);

  new IntersectionObserver(
    (entries) => {
      // A busy page gets several at once, oldest first, and the last is where the clip is now.
      onScreen = entries[entries.length - 1].isIntersecting;
      update();
    },
    { threshold: 0.35 },
  ).observe(video);

  reduceMotion.addEventListener("change", () => {
    if (reduceMotion.matches && choice !== "play") {
      video.pause();
    } else {
      update();
    }
  });
}

// A dialog opening or closing is seen on its own attribute, so nothing here needs to know which dialog it is.
const watch = new MutationObserver(() => updates.forEach((update) => update()));
for (const dialog of document.querySelectorAll("dialog")) {
  watch.observe(dialog, { attributes: true, attributeFilter: ["open"] });
}
