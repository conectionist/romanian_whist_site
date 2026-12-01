// The clips: each plays while it is on screen, unless the visitor asks for less motion or has paused
// it, and gets a round button of its own in place of the browser's controls. Without this script
// the browser's controls are there and nothing plays by itself.

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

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

  new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) {
        video.pause();
      } else if (choice === "play" || (choice === null && !reduceMotion.matches)) {
        play();
      }
    },
    { threshold: 0.35 },
  ).observe(video);

  reduceMotion.addEventListener("change", () => {
    if (reduceMotion.matches && choice !== "play") {
      video.pause();
    }
  });
}
