// The 18 screenshots and the clips of the Screenshots page. Only pages and components import this:
// a script that did would copy every original picture into the build whole.
import browserHand from "../assets/screenshots/browser-hand-8-cards.png";
import browserMenu from "../assets/screenshots/browser-menu.png";
import browserLobby from "../assets/screenshots/browser-sheet-lobby.png";
import browserOnline from "../assets/screenshots/browser-sheet-online.png";
import desktopBidding from "../assets/screenshots/desktop-bidding.png";
import desktopFinalResults from "../assets/screenshots/desktop-final-results.png";
import desktopForehead from "../assets/screenshots/desktop-forehead-round.png";
import desktopRoBidding from "../assets/screenshots/desktop-ro-bidding.png";
import desktopRoRules from "../assets/screenshots/desktop-ro-rules.png";
import desktopRoundHistory from "../assets/screenshots/desktop-round-history.png";
import desktopSixPlayers from "../assets/screenshots/desktop-table-6-players.png";
import desktopYourTurn from "../assets/screenshots/desktop-your-turn.png";
import terminalBidding from "../assets/screenshots/terminal-bidding.png";
import terminalFinalResults from "../assets/screenshots/terminal-final-results.png";
import terminalForehead from "../assets/screenshots/terminal-forehead-round.png";
import terminalMenu from "../assets/screenshots/terminal-menu.png";
import terminalOpponents from "../assets/screenshots/terminal-opponents.png";
import terminalYourTurn from "../assets/screenshots/terminal-your-turn.png";
import desktopMp4 from "../assets/video/desktop-gameplay.mp4";
import desktopPoster from "../assets/video/desktop-gameplay-poster.webp";
import desktopWebm from "../assets/video/desktop-gameplay.webm";
import desktopRoMp4 from "../assets/video/desktop-ro-gameplay.mp4";
import desktopRoPoster from "../assets/video/desktop-ro-gameplay-poster.webp";
import desktopRoWebm from "../assets/video/desktop-ro-gameplay.webm";
import terminalMp4 from "../assets/video/terminal-gameplay.mp4";
import terminalPoster from "../assets/video/terminal-gameplay-poster.webp";
import terminalWebm from "../assets/video/terminal-gameplay.webm";
import type { Lang } from "../i18n";
import type { Dictionary } from "../i18n/en";

export type Client = "desktop" | "terminal" | "browser";
/** The filters' order after "All". */
export const clientOrder: readonly Client[] = ["desktop", "terminal", "browser"];

/** A key of the dictionaries' `screenshots.captions`. */
export type CaptionKey = keyof Dictionary["screenshots"]["captions"];

export interface Screenshot {
  id: string;
  client: Client;
  picture: ImageMetadata;
  caption: CaptionKey;
  /** A word of another language inside the English caption, which the page marks with its own `lang`. */
  foreign?: string;
}

// The mock-up's order: desktop, browser, terminal.
export const screenshots: readonly Screenshot[] = [
  { id: "desktop-your-turn", client: "desktop", picture: desktopYourTurn, caption: "desktopYourTurn" },
  { id: "desktop-bidding", client: "desktop", picture: desktopBidding, caption: "bidding" },
  { id: "desktop-table-6-players", client: "desktop", picture: desktopSixPlayers, caption: "sixPlayers" },
  { id: "desktop-forehead-round", client: "desktop", picture: desktopForehead, caption: "forehead" },
  { id: "desktop-final-results", client: "desktop", picture: desktopFinalResults, caption: "finalResults" },
  { id: "desktop-round-history", client: "desktop", picture: desktopRoundHistory, caption: "roundHistory" },
  { id: "desktop-ro-bidding", client: "desktop", picture: desktopRoBidding, caption: "roBidding", foreign: "Licitație" },
  { id: "desktop-ro-rules", client: "desktop", picture: desktopRoRules, caption: "roRules", foreign: "Regulile pe scurt" },
  { id: "browser-hand-8-cards", client: "browser", picture: browserHand, caption: "browserHand" },
  { id: "browser-sheet-online", client: "browser", picture: browserOnline, caption: "browserOnline" },
  { id: "browser-sheet-lobby", client: "browser", picture: browserLobby, caption: "browserLobby" },
  { id: "browser-menu", client: "browser", picture: browserMenu, caption: "browserMenu" },
  { id: "terminal-menu", client: "terminal", picture: terminalMenu, caption: "terminalMenu" },
  { id: "terminal-opponents", client: "terminal", picture: terminalOpponents, caption: "terminalOpponents" },
  { id: "terminal-bidding", client: "terminal", picture: terminalBidding, caption: "bidding" },
  { id: "terminal-your-turn", client: "terminal", picture: terminalYourTurn, caption: "terminalYourTurn" },
  { id: "terminal-forehead-round", client: "terminal", picture: terminalForehead, caption: "forehead" },
  { id: "terminal-final-results", client: "terminal", picture: terminalFinalResults, caption: "terminalFinalResults" },
];

export interface Clip {
  client: "desktop" | "terminal";
  /** The WebM comes first in the page, then the MP4. */
  webm: string;
  mp4: string;
  /** The first frame, a finished WebP that is served as it is. */
  poster: ImageMetadata;
}

/** The clips of each language's page: the desktop client's own language, then the terminal's. */
export const clips: Record<Lang, readonly Clip[]> = {
  en: [
    { client: "desktop", webm: desktopWebm, mp4: desktopMp4, poster: desktopPoster },
    { client: "terminal", webm: terminalWebm, mp4: terminalMp4, poster: terminalPoster },
  ],
  ro: [
    { client: "desktop", webm: desktopRoWebm, mp4: desktopRoMp4, poster: desktopRoPoster },
    { client: "terminal", webm: terminalWebm, mp4: terminalMp4, poster: terminalPoster },
  ],
};
