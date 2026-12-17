import type { CardId } from "./cards";
import type { Meld } from "./melds";

export type GameMode = "standard" | "murder" | "kidnap";

export interface TunnelaPoints {
  normal: number;
  joker: number; // three ordinary jokers (the Tiplu's rank in another suit)
  tiplu: number;
  poplu: number;
  jhiplu: number;
}

// Defaults follow the common scale in the rules sheet; the host can change every value.
export interface Scoring {
  tiplu: [number, number]; // 1, 2 Tiplus
  popluJhiplu: [number, number, number]; // 1, 2, 3 of the same card
  marriage: [number, number]; // one marriage, two marriages (instead of their cards)
  tunnela: TunnelaPoints; // only tunnelas exposed at the start, only once their owner has seen
  outSeen: number; // paid to the winner by each seen opponent
  outUnseen: number; // paid to the winner by each unseen opponent
  dubleeBonus: number; // extra from each opponent when going out with eight dublees
}

export interface Settings {
  mode: GameMode;
  manCards: boolean; // printed jokers: not part of the standard game, always off
  scoring: Scoring;
}

export const DEFAULT_SCORING: Scoring = {
  tiplu: [3, 7],
  popluJhiplu: [2, 5, 10],
  marriage: [10, 30],
  tunnela: { normal: 5, joker: 10, tiplu: 25, poplu: 20, jhiplu: 20 },
  outSeen: 3,
  outUnseen: 10,
  dubleeBonus: 5,
};

export const DEFAULT_SETTINGS: Settings = { mode: "standard", manCards: false, scoring: DEFAULT_SCORING };

// Fills in values missing from rooms saved by older versions.
export function withDefaults(s: Settings): Settings {
  const sc = { ...DEFAULT_SCORING, ...s?.scoring };
  return {
    mode: s?.mode === "kidnap" ? "kidnap" : "standard",
    manCards: false,
    scoring: {
      tiplu: sc.tiplu,
      popluJhiplu: sc.popluJhiplu,
      marriage: sc.marriage,
      tunnela: { ...DEFAULT_SCORING.tunnela, ...sc.tunnela },
      outSeen: sc.outSeen,
      outUnseen: sc.outUnseen,
      dubleeBonus: sc.dubleeBonus,
    },
  };
}

export interface Seat {
  playerId: string;
  nickname: string;
  avatar: string;
  ready: boolean;
}

export type SeenBy = "sequences" | "dublees" | null;

export interface PlayerGame {
  playerId: string;
  hand: CardId[];
  shown: Meld[];
  seen: SeenBy;
  hasDrawn: boolean; // has drawn at least once this round (ends the tunnela-exposing window)
  pickedFromDiscard: CardId | null; // may not be discarded on the same turn
}

export type Phase = "draw" | "discard" | "pickTiplu";

export interface GameEvent {
  seq: number;
  seat: number;
  type: "drawStock" | "drawDiscard" | "discard" | "show" | "expose" | "tiplu" | "finish" | "deal" | "auto";
  card?: CardId;
}

export interface Game {
  players: PlayerGame[];
  stock: CardId[];
  discard: CardId[];
  tiplu: CardId | null;
  turn: number;
  phase: Phase;
  event: GameEvent;
}

export interface PlayerResult {
  playerId: string;
  nickname: string;
  avatar: string;
  seen: SeenBy;
  maal: number; // maal points as counted under the mode
  rawMaal: number; // maal points before the mode was applied
  tunnelaPoints: number;
  delta: number;
  total: number;
  hand: CardId[];
  shown: Meld[];
  finalMelds?: Meld[];
  breakdown: string[];
}

export interface RoundResult {
  round: number;
  winnerId: string | null;
  byDublees: boolean;
  tiplu: CardId | null;
  mode: GameMode;
  players: PlayerResult[];
}

// One line of the Marriage points table.
export interface RoundSummary {
  round: number;
  winnerId: string | null;
  deltas: Record<string, number>;
  maal: Record<string, number>;
}

// One public line of the move history; cards here were seen by everyone at the table.
export interface Move {
  id: number;
  playerId: string;
  type: "drew" | "picked" | "threw" | "showed" | "exposed" | "tiplu" | "won" | "auto" | "deal";
  card?: CardId;
  count?: number;
}

export interface RoomState {
  code: string;
  hostId: string;
  status: "lobby" | "playing" | "roundEnd";
  seats: Seat[];
  settings: Settings;
  scores: Record<string, number>;
  round: number;
  dealer: number;
  game: Game | null;
  result: RoundResult | null;
  log: string[];
  actionIds: string[];
  history?: RoundSummary[];
  chat?: ChatMessage[];
  moves?: Move[];
}

export interface ChatMessage {
  id: number;
  playerId: string;
  text: string;
  at: number;
}
