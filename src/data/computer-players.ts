// The rows of About's table of computer players, in the order of the design. Their names and
// descriptions are in the dictionaries, under `about.players.rows`, by id.
import type { Dictionary } from "../i18n/en";

export type ComputerPlayerId = keyof Dictionary["about"]["players"]["rows"];

export interface ComputerPlayer {
  id: ComputerPlayerId;
  /** How many of the nine computer players the row stands for. */
  players: number;
  /**
   * The name is a family and the members it lists, so where the table is tight it is drawn in two lines, the first word and
   * then the rest. It is a mark of its own, since the number of players says how many there are, not how the name is drawn.
   */
  nameInTwoLines?: true;
}

export const computerPlayers: readonly ComputerPlayer[] = [
  { id: "random", players: 1 },
  { id: "firstCard", players: 1 },
  { id: "lowRisk", players: 1 },
  { id: "ducking", players: 1 },
  { id: "cyborg", players: 1 },
  { id: "reckonerAlpha", players: 1 },
  { id: "reckonerOthers", players: 3, nameInTwoLines: true },
];

/** A name drawn in two lines, as its first word and the rest; a name of one word is not split. */
export function inTwoLines(name: string): [string, string] | null {
  const at = name.indexOf(" ");
  return at < 0 ? null : [name.slice(0, at), name.slice(at + 1)];
}
