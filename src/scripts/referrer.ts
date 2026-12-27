// The referrer of a visitor whom the language script moves to the other language's page. The pages send
// none, so without this the page they end on would count them as having come from nowhere.

export const REFERRER_KEY = "whist-site-referrer";

// The storage is asked for inside the try, since reading the property is what throws when it is refused.
export function keepReferrer(storage: () => Storage, referrer: string): void {
  if (referrer === "") {
    return;
  }
  try {
    storage().setItem(REFERRER_KEY, referrer);
  } catch {
    // A refused storage only loses the referrer.
  }
}

/** The kept referrer, which is removed, or null when there is none. */
export function takeReferrer(storage: () => Storage): string | null {
  try {
    const kept = storage().getItem(REFERRER_KEY);
    storage().removeItem(REFERRER_KEY);
    return kept;
  } catch {
    return null;
  }
}

/** The referrer to show in place of the page's own, or null to leave the page's. */
export function referrerToShow(own: string, kept: string | null): string | null {
  return own === "" && kept !== null && /^https?:\/\//i.test(kept) ? kept : null;
}
