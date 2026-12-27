// Counts visits with the Rybbit that the server in front names, when it names one. Nothing is asked for before
// the page has loaded, nothing in the page waits for this, and a failure costs the page nothing.
import { readSettings, type AnalyticsSettings } from "./analytics-settings";
import { referrerToShow, takeReferrer } from "./referrer";

const SETTINGS_PATH = `${import.meta.env.BASE_URL.replace(/\/?$/, "/")}analytics.json`;
const TIMEOUT_MS = 5000;

// Read at once, so that it leaves the tab's storage whether analytics is on or not.
const kept = takeReferrer(() => sessionStorage);

async function askServer(): Promise<AnalyticsSettings | null> {
  // AbortSignal.timeout is missing in browsers the site still opens in.
  const gaveUp = new AbortController();
  const timer = setTimeout(() => gaveUp.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(SETTINGS_PATH, { signal: gaveUp.signal });
    if (!response.ok) {
      throw new Error(`${SETTINGS_PATH} answered ${response.status}`);
    }
    const answer: unknown = await response.json();
    const settings = readSettings(answer);
    if (settings === undefined) {
      throw new Error(answer === "invalid" ? "RYBBIT_SITE_ID and RYBBIT_SCRIPT_URL are not usable" : `${SETTINGS_PATH} says nothing usable`);
    }
    return settings;
  } finally {
    clearTimeout(timer);
  }
}

// About's Credits say that visits are counted, which the server in front alone knows.
function showCredit(host: string): void {
  for (const row of document.querySelectorAll<HTMLElement>("[data-analytics-credit]")) {
    const name = row.querySelector("[data-analytics-host]");
    if (name !== null) {
      name.textContent = host;
      row.hidden = false;
    }
  }
}

// Rybbit reads document.referrer for each visit.
function showReferrer(): void {
  const referrer = referrerToShow(document.referrer, kept);
  if (referrer !== null) {
    Object.defineProperty(document, "referrer", { configurable: true, get: () => referrer });
  }
}

function addScript({ siteId, scriptUrl }: AnalyticsSettings): void {
  const script = document.createElement("script");
  script.async = true;
  script.src = scriptUrl;
  script.dataset.siteId = siteId;
  script.onerror = () => console.warn(`Analytics is off: ${scriptUrl} did not load`);
  document.head.append(script);
}

async function start(): Promise<void> {
  const settings = await askServer();
  if (settings === null) {
    return;
  }
  showCredit(new URL(settings.scriptUrl).host);
  showReferrer();
  addScript(settings);
}

function run(): void {
  start().catch((error: unknown) => console.warn("Analytics is off:", error));
}

// Waiting for load keeps a host that hangs from holding the page back.
function runOnceLoaded(): void {
  if (document.readyState === "complete") {
    run();
  } else {
    addEventListener("load", run, { once: true });
  }
}

// A browser may prepare a page ahead of a visit that never comes, and such a page loads unseen.
if ((document as Document & { prerendering?: boolean }).prerendering === true) {
  document.addEventListener("prerenderingchange", runOnceLoaded, { once: true });
} else {
  runOnceLoaded();
}
