// Takes over a plain click on a screenshot's link and shows the same picture in the page's <dialog>.
// The link still works without this script, and for a modified or middle click. The viewer goes
// through the tiles that are showing, in their order, so it follows the filter.
import { DRAG_SLOP, positionText, stepIndex, swipeStep } from "./viewer-steps";

const dialog = document.querySelector<HTMLDialogElement>("#screenshot-viewer");

function part<T extends Element>(selector: string): T | null {
  return dialog?.querySelector<T>(selector) ?? null;
}

const image = part<HTMLImageElement>("[data-viewer-image]");
const client = part<HTMLElement>("[data-viewer-client]");
const caption = part<HTMLElement>("[data-viewer-caption]");
const position = part<HTMLElement>("[data-viewer-position]");

if (dialog && image && client && caption && position && typeof dialog.showModal === "function") {
  const pattern = dialog.dataset.position ?? "{n} / {total}";
  let tiles: HTMLAnchorElement[] = [];
  let current = 0;
  let opener: HTMLElement | null = null;
  // Which picture is the one being waited for, so that a file that arrives late is not taken for the current one.
  let loading = 0;
  // The listeners of the picture being waited for, taken off when the next one is asked for.
  let previous: AbortController | null = null;

  // The browser paints the old picture until the new file has come: it is hidden instead, in a box the size
  // the new one will be. The thumbnail's width and height are the file's own.
  const load = (tile: HTMLAnchorElement): void => {
    const token = ++loading;
    const thumbnail = tile.querySelector("img");
    image.style.setProperty("--w", thumbnail?.getAttribute("width") ?? "1");
    image.style.setProperty("--h", thumbnail?.getAttribute("height") ?? "1");
    image.classList.add("pending");
    // decode() answers for the picture on show until the new file has come, as the specification has it, so it is asked of after the load.
    // A load event while the new file has not come, as one of a picture stepped past may be, is waited out: complete says so, where WebKit's currentSrc is the new address already.
    previous?.abort();
    const listening = (previous = new AbortController());
    const arrived = new Promise<void>((resolve) => {
      const settle = (): void => {
        listening.abort();
        resolve();
      };
      image.addEventListener("load", () => image.complete && image.currentSrc === tile.href && settle(), { signal: listening.signal });
      image.addEventListener("error", settle, { signal: listening.signal });
    });
    image.src = tile.href;
    const ready = (): void => {
      if (token === loading) {
        image.classList.remove("pending");
      }
    };
    arrived.then(() => image.decode()).then(ready, ready);
  };

  const show = (index: number): void => {
    current = index;
    const tile = tiles[index];
    const words = tile.querySelector<HTMLElement>("[data-caption]");
    load(tile);
    client.textContent = tile.querySelector("[data-badge]")?.textContent ?? "";
    // A copy of the caption's nodes, so that a word of another language keeps its own `lang`.
    caption.replaceChildren(...(words?.cloneNode(true).childNodes ?? []));
    position.textContent = positionText(pattern, index + 1, tiles.length);
  };

  const step = (by: 1 | -1): void => show(stepIndex(current, by, tiles.length));

  for (const tile of document.querySelectorAll<HTMLAnchorElement>("a[data-tile]")) {
    tile.addEventListener("click", (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      tiles = [...document.querySelectorAll<HTMLAnchorElement>("li[data-client]:not([hidden]) a[data-tile]")];
      const index = tiles.indexOf(tile);
      if (index < 0) {
        return;
      }
      event.preventDefault();
      markZoom();
      // A close that has not been announced yet is of the opening before this one: its tile gets the focus now.
      if (!dialog.open) {
        giveFocusBack();
      }
      opener = tile;
      show(index);
      dialog.showModal();
    });
  }

  for (const button of dialog.querySelectorAll<HTMLButtonElement>("[data-viewer-step]")) {
    button.addEventListener("click", () => step(button.dataset.viewerStep === "1" ? 1 : -1));
  }
  part<HTMLButtonElement>("[data-viewer-close]")?.addEventListener("click", () => dialog.close());

  // Safari doesn't focus a link that was clicked, so the browser has no tile to give focus back to.
  const giveFocusBack = (): void => {
    opener?.focus();
    opener = null;
  };
  // The event comes as a task of its own, so the viewer may be open again by then: that close was already dealt with.
  dialog.addEventListener("close", () => {
    if (dialog.open) {
      return;
    }
    loading += 1;
    image.removeAttribute("src");
    giveFocusBack();
  });

  dialog.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) {
      return;
    }
    event.preventDefault();
    step(event.key === "ArrowRight" ? 1 : -1);
  });

  // The dark ground closes the viewer, if the press and the click were both on it: a drag that
  // began on the picture and ended beside it is not a click on the ground.
  const onGround = (target: EventTarget | null): boolean => target instanceof Element && target.closest("img, button, figcaption span") === null;
  let pressedOnGround = false;
  // One finger, the first, makes a swipe. A second one down is a pinch, which is not.
  let swipe: { id: number; x: number; y: number } | null = null;

  // A visitor who has zoomed in pans the picture with a sideways drag, and the browser needs the dialog's
  // touch-action to allow it before the gesture begins, so the state is on the dialog as soon as the zoom changes.
  const visual = window.visualViewport;
  const zoomed = (): boolean => (visual?.scale ?? 1) > 1.01;
  const markZoom = (): void => {
    dialog.toggleAttribute("data-zoomed", zoomed());
  };
  visual?.addEventListener("resize", markZoom);

  dialog.addEventListener("pointerdown", (event) => {
    pressedOnGround = onGround(event.target);
    markZoom();
    if (event.pointerType === "mouse" || swipe !== null || !event.isPrimary || zoomed()) {
      swipe = null;
    } else {
      swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
    }
  });
  dialog.addEventListener("click", (event) => {
    if (pressedOnGround && onGround(event.target)) {
      dialog.close();
    }
    pressedOnGround = false;
  });

  dialog.addEventListener("pointerup", (event) => {
    if (swipe === null || event.pointerId !== swipe.id) {
      return;
    }
    const by = swipeStep(event.clientX - swipe.x, event.clientY - swipe.y);
    swipe = null;
    if (by !== 0 && !zoomed()) {
      step(by);
    }
  });
  dialog.addEventListener("pointercancel", () => {
    swipe = null;
  });

  // The browser makes a fling of its own out of a fast drag, and a tap that comes while it lives is spent on stopping it,
  // so the first tap after a swipe did nothing. A swipe is kept from it: one finger, not zoomed in, more sideways than up
  // and down, which is judged once, at the start, so a drag that began up and down stays the browser's to scroll.
  let drag: { x: number; y: number; sideways: boolean | null } | null = null;
  dialog.addEventListener(
    "touchstart",
    (event) => {
      drag = event.touches.length === 1 && !zoomed() ? { x: event.touches[0].clientX, y: event.touches[0].clientY, sideways: null } : null;
    },
    { passive: true },
  );
  dialog.addEventListener(
    "touchmove",
    (event) => {
      if (drag === null || event.touches.length !== 1 || zoomed()) {
        drag = null;
        return;
      }
      if (drag.sideways === null) {
        const across = Math.abs(event.touches[0].clientX - drag.x);
        const down = Math.abs(event.touches[0].clientY - drag.y);
        if (Math.max(across, down) < DRAG_SLOP) {
          return;
        }
        drag.sideways = across > down;
      }
      if (drag.sideways && event.cancelable) {
        event.preventDefault();
      }
    },
    { passive: false },
  );
  dialog.addEventListener("touchend", () => {
    drag = null;
  });
  dialog.addEventListener("touchcancel", () => {
    drag = null;
  });
}
