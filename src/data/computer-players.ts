// The rows of About's table of computer players, in the order of the design. Their names and
// descriptions are in the dictionaries, under `about.players.rows`, by id.
import type { Dictionary } from "../i18n/en";

export type ComputerPlayerId = keyof Dictionary["about"]["players"]["rows"];

export interface ComputerPlayer {
  id: ComputerPlayerId;
  /** How many of the nine computer players the row stands for. */
  players: number;
}

export const computerPlayers: readonly ComputerPlayer[] = [
  { id: "random", players: 1 },
  { id: "firstCard", players: 1 },
  { id: "lowRisk", players: 1 },
  { id: "ducking", players: 1 },
  { id: "cyborg", players: 1 },
  { id: "reckonerAlpha", players: 1 },
  { id: "reckonerOthers", players: 3 },
];
